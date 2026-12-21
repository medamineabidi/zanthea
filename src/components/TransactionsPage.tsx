import { useState, useEffect, useRef, useMemo } from "react";
import {
  Pencil,
  Trash2,
  X,
  CirclePlus,
  CircleMinus,
  HandCoins,
  Scissors,
  ArrowDownToLine,
  ArrowUpFromLine,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageShell } from "@/components/shared/PageShell";
import { CenteredState } from "@/components/shared/CenteredState";
import { Divider } from "@/components/shared/Divider";
import { transactionTabs } from "@/constants/transactions";
import { formatTransactionDate } from "@/lib/dateUtils";
import { getTotalPrice } from "@/lib/transactionUtils";
import { formatNumber, formatAccountingMoney, formatTransactionMoney } from "@/lib/format";
import { AssetLogo } from "./AssetLogo";
import { ZantheaTooltip } from "./shared/ZantheaTooltip";
import { SegmentedToggle } from "@/components/shared/SegmentedToggle";
import type { TransactionRecord, TransactionTab, AssetRef } from "@/types";

const activeTabStorageKey = "zanthea.transactions.activeTab";

const transactionTabsList = [
  "Purchases",
  "Sells",
  "Dividends",
  "Splits",
  "Deposits",
  "Withdrawals",
] as const;

function getInitialTab(): TransactionTab {
  if (typeof window === "undefined") return "Purchases";
  try {
    const raw = localStorage.getItem(activeTabStorageKey);
    if (raw && transactionTabsList.includes(raw as TransactionTab)) {
      return raw as TransactionTab;
    }
    localStorage.setItem(activeTabStorageKey, "Purchases");
  } catch {
  }
  return "Purchases";
}

function persistTab(tab: TransactionTab): void {
  try {
    localStorage.setItem(activeTabStorageKey, tab);
  } catch {
  }
}

interface TransactionsPageProps {
  records: TransactionRecord[];
  onNewTransaction: () => void;
  onEditTransaction: (record: TransactionRecord) => void;
  onRemoveTransactions: (ids: string[]) => void;
  loading?: boolean;
  error?: string | null;
}

type SortKey =
  | "ticker"
  | "date"
  | "purchasedShares"
  | "currentShares"
  | "price"
  | "total"
  | "fees"
  | "notes";

type SortDirection = "asc" | "desc";

const transactionTabIcons: Record<
  TransactionTab,
  React.ComponentType<{ className?: string }>
> = {
  Purchases: CirclePlus,
  Sells: CircleMinus,
  Dividends: HandCoins,
  Splits: Scissors,
  Deposits: ArrowDownToLine,
  Withdrawals: ArrowUpFromLine,
};

const transactionRowIcons: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  deposit: ArrowDownToLine,
  withdrawal: ArrowUpFromLine,
  dividend: HandCoins,
};

function SortableHeader({
  label,
  sortKey: columnKey,
  activeSortKey,
  direction,
  onSort,
  className = "",
  activeClassName = "",
}: {
  label: string;
  sortKey: SortKey;
  activeSortKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
  className?: string;
  activeClassName?: string;
}) {
  const active = activeSortKey === columnKey;

  return (
    <button
      type="button"
      onClick={() => onSort(columnKey)}
      className={`inline-flex items-center gap-1 transition-colors duration-150 ${
        active ? "text-zinc-300" : "text-zinc-600 hover:text-zinc-400"
      } ${className} ${active ? activeClassName : ""}`}
      aria-sort={
        active ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
    >
      {label}
      {active && (
        <span className="inline-flex items-center text-zinc-500">
          {direction === "asc" ? (
            <svg
              className="h-3 w-3"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9V3M6 3L3 5.5M6 3L9 5.5" />
            </svg>
          ) : (
            <svg
              className="h-3 w-3"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 3V9M6 9L3 6.5M6 9L9 6.5" />
            </svg>
          )}
        </span>
      )}
    </button>
  );
}

function RowAccent({ active }: { active: boolean }) {
  return (
      <span
          className="pointer-events-none absolute left-0 top-0 bottom-0 w-[2px] rounded-r-full transition-opacity duration-200"
          style={{
            opacity: active ? 1 : 0,
            background:
                "linear-gradient(180deg, rgba(140, 165, 151, 0.9), rgba(140, 165, 151, 0.1))",
          }}
      />
  );
}

function rowSummaryValue(row: TransactionRecord): string {
  if (row.type === "dividend") {
    if (row.amountInCurrency == null) return "—";
    return formatTransactionMoney(row.amountInCurrency, row.currency ?? null, row.unit);
  }
  if (row.type === "split") return `${row.purchasedShares.toFixed(0)}:1`;
  if (row.type === "deposit" || row.type === "withdrawal") {
    if (row.amountInCurrency == null) return "—";
    return formatAccountingMoney(row.amountInCurrency, { decimals: 4 });
  }
  return formatTransactionMoney(getTotalPrice(row), row.currency ?? null, row.unit);
}

function AnimatedCounter({ value }: { value: number }) {
  return (
    <div className="relative inline-flex h-4 overflow-hidden font-data text-xs font-medium text-zinc-200 tabular-nums">
      <AnimatePresence mode="popLayout">
        <motion.span
          key={value}
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 32 }}
          className="inline-block"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

export function TransactionsPage({
  records,
  onNewTransaction: _onNewTransaction,
  onEditTransaction,
  onRemoveTransactions,
  loading = false,
  error = null,
}: TransactionsPageProps) {
  // _onNewTransaction is part of the page contract — it remains available on
  // the props interface for consumers (e.g. App.tsx, Sidebar) that open the
  // New Transaction modal. The modal trigger lives outside the page body.

  const [activeTab, setActiveTab] = useState<TransactionTab>(getInitialTab);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection(key === "date" ? "desc" : "asc");
    }
  }

  function handleTabChange(tab: TransactionTab) {
    setActiveTab(tab);
    persistTab(tab);
    setSelectedIds([]);
  }

  const isCashTab = activeTab === "Deposits" || activeTab === "Withdrawals";
  const isDividendTab = activeTab === "Dividends";
  const isSplitTab = activeTab === "Splits";
  const isTradeTab = activeTab === "Purchases" || activeTab === "Sells";
  const showCurrentShares = activeTab === "Purchases";

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const prevRecordIdsRef = useRef<Set<string>>(new Set(records.map((r) => r.id)));

  useEffect(() => {
    const valid = new Set(records.map((r) => r.id));
    setSelectedIds((current) => current.filter((id) => valid.has(id)));
  }, [records]);

  useEffect(() => {
    const currentIds = new Set(records.map((r) => r.id));
    const added = records.filter((r) => !prevRecordIdsRef.current.has(r.id));
    prevRecordIdsRef.current = currentIds;

    if (added.length === 1) {
      const newType = added[0]?.type;
      const newTab = newType === "sell" ? "Sells" as TransactionTab
        : newType === "purchase" ? "Purchases" as TransactionTab
        : newType === "dividend" ? "Dividends" as TransactionTab
        : newType === "split" ? "Splits" as TransactionTab
        : newType === "deposit" ? "Deposits" as TransactionTab
        : newType === "withdrawal" ? "Withdrawals" as TransactionTab
        : null;
      if (newTab) {
        setActiveTab(newTab);
        persistTab(newTab);
        setSelectedIds([]);
      }
    }
  }, [records]);

  const purchaseRows = records.filter((record) => record.type === "purchase");
  const sellRows = records.filter((record) => record.type === "sell");
  const dividendRows = records.filter((record) => record.type === "dividend");
  const splitRows = records.filter((record) => record.type === "split");
  const depositRows = records.filter((record) => record.type === "deposit");
  const withdrawalRows = records.filter(
    (record) => record.type === "withdrawal",
  );

  const visibleRows = useMemo(() => {
    const base =
      activeTab === "Purchases"
        ? purchaseRows
        : activeTab === "Sells"
          ? sellRows
          : activeTab === "Dividends"
            ? dividendRows
            : activeTab === "Splits"
              ? splitRows
              : activeTab === "Deposits"
                ? depositRows
                : withdrawalRows;

    const sorted = [...base];
    sorted.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "ticker":
          cmp = (a.ticker || "").localeCompare(b.ticker || "", undefined, {
            sensitivity: "base",
          });
          break;
        case "date":
          cmp =
            new Date(a.purchaseDate).getTime() -
            new Date(b.purchaseDate).getTime();
          break;
        case "purchasedShares":
          cmp = a.purchasedShares - b.purchasedShares;
          break;
        case "currentShares":
          cmp = a.currentShares - b.currentShares;
          break;
        case "price":
          cmp = a.pricePerShare - b.pricePerShare;
          break;
        case "total":
          cmp = getTotalPrice(a) - getTotalPrice(b);
          break;
        case "fees":
          cmp = a.fees - b.fees;
          break;
        case "notes": {
          const aNotes = (a.notes || "").toLowerCase();
          const bNotes = (b.notes || "").toLowerCase();
          if (aNotes && !bNotes) cmp = -1;
          else if (!aNotes && bNotes) cmp = 1;
          else
            cmp = aNotes.localeCompare(bNotes, undefined, {
              sensitivity: "base",
            });
          break;
        }
        default:
          cmp = 0;
      }
      if (sortDirection === "desc") cmp = -cmp;
      return cmp;
    });
    return sorted;
  }, [
    activeTab,
    purchaseRows,
    sellRows,
    dividendRows,
    splitRows,
    depositRows,
    withdrawalRows,
    sortKey,
    sortDirection,
  ]);

  const visibleCount = visibleRows.length;
  const selectedVisibleCount = visibleRows.filter((r) =>
    selectedSet.has(r.id),
  ).length;
  const allVisibleSelected =
    visibleCount > 0 && selectedVisibleCount === visibleCount;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const tabCounts: Record<TransactionTab, number> = {
    Purchases: purchaseRows.length,
    Sells: sellRows.length,
    Dividends: dividendRows.length,
    Splits: splitRows.length,
    Deposits: depositRows.length,
    Withdrawals: withdrawalRows.length,
  };

  function toggleSelected(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  }

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds((current) => current.filter((id) => !selectedSet.has(id)));
    } else {
      const visibleIds = new Set(visibleRows.map((r) => r.id));
      setSelectedIds((current) => {
        const next = new Set(current);
        visibleIds.forEach((id) => next.add(id));
        return Array.from(next);
      });
    }
  }

   async function handleRemove(ids: string[]) {
     try {
       await onRemoveTransactions(ids);
       setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
     } catch {
       // Keep selection on failure so the user can retry.
     }
   }

   return (
    <PageShell
      header={
        <PageHeader
          title="Transactions"
          subtitle="Portfolio activity"
          bottom={<Divider />}
        />
      }
    >
      {error ? (
        <CenteredState>
          <div className="text-center">
            <p className="font-ui text-lg font-semibold text-rose-400">
              Failed to load transactions
            </p>
            <p className="mt-2 text-sm text-zinc-500">{error}</p>
          </div>
        </CenteredState>
      ) : loading ? (
        <CenteredState>
          <LoadingState />
        </CenteredState>
      ) : (
          <>
            {/* OUTER WRAPPER: Pure flex containment to fit PageShell perfectly and block page scrollbars */}
            <div className="flex flex-col min-h-0 w-full overflow-hidden">
              <div className="relative z-10 flex flex-col min-h-0 flex-1 px-5 sm:px-7 pb-28 w-11/12 mx-auto">

              {/* Controls */}
                <div
                    className="flex shrink-0 items-center gap-1.5 animate-[pageEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
                    style={{ animationDelay: "50ms" }}
                >
                  <SegmentedToggle
                      radius="default"
                      options={transactionTabs.map((tab) => ({
                        value: tab.label,
                        label: tab.label,
                        icon: transactionTabIcons[tab.label],
                      }))}
                      value={activeTab}
                      onChange={handleTabChange}
                      suffix={(tab) => tabCounts[tab]}
                  />
                </div>

                      {/* LEDGER FRAME: Grid with auto height header and 1fr scrollable body, capped at 600px */}
                      <div
                          className="relative mt-5 grid max-h-full grid-rows-[auto_minmax(0,1fr)] min-h-0 w-full rounded-xl border border-zinc-800/40 bg-zinc-900/20 overflow-hidden transition-colors duration-200 hover:bg-zinc-900/30 animate-[pageEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
                      >
                  {/* Table header */}
                  <div className="flex items-center px-5 pt-3 pb-2 border-b border-zinc-800/40 bg-transparent shrink-0">
                    <div className="flex items-center gap-6 w-full">
                      <div className="w-5 shrink-0">
                        <ZantheaTooltip content="Select all">
                          <button
                              type="button"
                              onClick={toggleSelectAll}
                              disabled={visibleCount === 0}
                              aria-label="Select all visible transactions"
                              className={`flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors duration-200 ${
                                  allVisibleSelected
                                      ? "border-zinc-400 bg-zinc-200 text-zinc-950"
                                      : someVisibleSelected
                                          ? "border-zinc-400 bg-zinc-200 text-zinc-950"
                                          : "border-zinc-700 bg-transparent text-transparent hover:border-zinc-500"
                              } ${visibleCount === 0 ? "opacity-40" : "cursor-pointer"}`}
                          >
                            <svg
                                className="h-2.5 w-2.5"
                                viewBox="0 0 12 12"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                              {someVisibleSelected && !allVisibleSelected ? (
                                  <line x1="2" y1="6" x2="10" y2="6" />
                              ) : (
                                  <path d="M2.5 6l2.5 2.5 4.5-4.5" />
                              )}
                            </svg>
                          </button>
                        </ZantheaTooltip>
                      </div>

                      {/* Type / Ticker column */}
                      <div className="flex-1 min-w-0">
                        <SortableHeader
                            label={isCashTab ? "Type" : "Ticker & name"}
                            sortKey="ticker"
                            activeSortKey={sortKey}
                            direction={sortDirection}
                            onSort={handleSort}
                            className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                        />
                      </div>

                      {/* Date */}
                      <div className="w-28 shrink-0 text-right">
                        <SortableHeader
                            label="Date"
                            sortKey="date"
                            activeSortKey={sortKey}
                            direction={sortDirection}
                            onSort={handleSort}
                            className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                        />
                      </div>

                      {/* Shares / Amount */}
                      {isCashTab ? (
                          <div className="w-28 shrink-0 text-right">
                        <span className="font-ui text-[9px] font-medium uppercase tracking-[0.16em] text-zinc-600">
                          Amount
                        </span>
                          </div>
                      ) : (
                          <>
                            <div className="w-24 shrink-0 text-right">
                              <SortableHeader
                                  label="Purchased shares"
                                  sortKey="purchasedShares"
                                  activeSortKey={sortKey}
                                  direction={sortDirection}
                                  onSort={handleSort}
                                  className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                              />
                            </div>
                            {showCurrentShares && (
                                <div className="w-20 shrink-0 text-right">
                                  <SortableHeader
                                      label="Current shares"
                                      sortKey="currentShares"
                                      activeSortKey={sortKey}
                                      direction={sortDirection}
                                      onSort={handleSort}
                                      className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                                  />
                                </div>
                            )}
                          </>
                      )}

                      {isTradeTab && (
                          <div className="w-24 shrink-0 text-right hidden md:block">
                            <SortableHeader
                                label="Price / share"
                                sortKey="price"
                                activeSortKey={sortKey}
                                direction={sortDirection}
                                onSort={handleSort}
                                className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                            />
                          </div>
                      )}
                      {isDividendTab && (
                          <div className="w-24 shrink-0 text-right hidden md:block">
                        <span className="font-ui text-[9px] font-medium uppercase tracking-[0.16em] text-zinc-600">
                          Dividend
                        </span>
                          </div>
                      )}
                      {isSplitTab && (
                          <div className="w-24 shrink-0 text-right hidden md:block">
                        <span className="font-ui text-[9px] font-medium uppercase tracking-[0.16em] text-zinc-600">
                          Ratio
                        </span>
                          </div>
                      )}
                      {isTradeTab && (
                          <div className="w-28 shrink-0 text-right hidden lg:block">
                            <SortableHeader
                                label="Total"
                                sortKey="total"
                                activeSortKey={sortKey}
                                direction={sortDirection}
                                onSort={handleSort}
                                className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                            />
                          </div>
                      )}
                      {isTradeTab && (
                          <div className="w-20 shrink-0 text-right hidden sm:block">
                            <SortableHeader
                                label="Fees"
                                sortKey="fees"
                                activeSortKey={sortKey}
                                direction={sortDirection}
                                onSort={handleSort}
                                className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                            />
                          </div>
                      )}
                      <div className="flex-1 min-w-[120px] hidden lg:block">
                        <SortableHeader
                            label="Notes"
                            sortKey="notes"
                            activeSortKey={sortKey}
                            direction={sortDirection}
                            onSort={handleSort}
                            className="font-ui text-[9px] font-medium uppercase tracking-[0.16em]"
                        />
                      </div>
                    </div>
                  </div>

                    {/* Rows container: */}
                    <div className="min-h-0 overflow-y-auto overflow-x-hidden">
                    {visibleCount > 0 ? (
                        <AnimatePresence mode="popLayout">
                          {visibleRows.map((row) => {
                              const isSelected = selectedSet.has(row.id);
                              const isHovered = hoveredId === row.id;
                              const asset: AssetRef = {
                                ticker: row.ticker || "",
                                name: row.name,
                                asset_type: row.asset_type ?? "Other",
                                logo_url: row.logo_url,
                              };

                              return (
                                  <motion.div
                                        key={row.id}
                                      layout
                                      initial={{ opacity: 0, y: 8 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      exit={{ opacity: 0, y: 8 }}
                                      transition={{
                                        duration: 0.32,
                                        ease: [0.22, 1, 0.36, 1],
                                      }}
                                      onMouseEnter={() => setHoveredId(row.id)}
                                      onMouseLeave={() => setHoveredId(null)}
                                      onClick={() => toggleSelected(row.id)}
                                      className={`relative flex items-center px-5 py-2 border-t border-zinc-800/30 cursor-pointer transition-colors duration-150 ${
                                          isSelected
                                              ? "bg-white/[0.04]"
                                              : "hover:bg-white/[0.02]"
                                      }`}
                                  >
                                    <RowAccent active={isHovered || isSelected} />

                                    <div className="flex items-center gap-6 w-full">
                                      <div className="w-5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              toggleSelected(row.id);
                                            }}
                                            aria-label={`Select ${row.ticker || ""}`}
                                            className={`flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors duration-200 ${
                                                isSelected
                                                    ? "border-zinc-400 bg-zinc-200 text-zinc-950"
                                                    : "border-zinc-700 bg-transparent text-transparent hover:border-zinc-500"
                                            }`}
                                        >
                                          <svg
                                              className="h-2.5 w-2.5"
                                              viewBox="0 0 12 12"
                                              fill="none"
                                              stroke="currentColor"
                                              strokeWidth="2"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                          >
                                            <path d="M2.5 6l2.5 2.5 4.5-4.5" />
                                          </svg>
                                        </button>
                                      </div>

                                      <div className="flex-1 min-w-0">
                                        {isCashTab ? (
                                            <div className="flex items-center gap-2.5">
                                              {transactionRowIcons[row.type] && (
                                                  <span
                                                      className={`inline-flex items-center justify-center ${
                                                          row.type === "deposit"
                                                              ? "text-emerald-400"
                                                              : row.type === "withdrawal"
                                                                  ? "text-rose-400"
                                                                  : "text-amber-400"
                                                      }`}
                                                  >
                                          {(() => {
                                            const Icon =
                                                transactionRowIcons[row.type];
                                            return Icon ? (
                                                <Icon className="h-3.5 w-3.5" />
                                            ) : null;
                                          })()}
                                        </span>
                                              )}
                                              <span
                                                  className={`inline-flex items-center rounded-md border border-white/[0.07] px-2 py-0.5 font-data text-[11px] tabular-nums ${
                                                      row.type === "deposit"
                                                          ? "text-emerald-400"
                                                          : "text-rose-400"
                                                  }`}
                                              >
                                        {row.type === "deposit"
                                            ? "DEPOSIT"
                                            : "WITHDRAWAL"}
                                        </span>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-2.5">
                                              <AssetLogo asset={asset} size={18} />
                                              <div className="min-w-0">
                                                <p className="truncate font-data text-[12px] font-normal text-zinc-100">
                                                  {row.ticker || ""}
                                                </p>
                                                <p className="truncate font-ui text-[10px] text-zinc-600">
                                                  {row.name}
                                                </p>
                                              </div>
                                            </div>
                                        )}
                                      </div>

                                      <div className="w-28 shrink-0 text-right">
                                        <p className="font-data text-[12px] text-zinc-300 tabular-nums">
                                          {formatTransactionDate(row.purchaseDate)}
                                        </p>
                                      </div>

                                      {isCashTab ? (
                                          <div className="w-28 shrink-0 text-right">
                                    <span className="inline-flex items-center rounded-md border border-white/[0.07] px-2 py-0.5 font-data text-[11px] text-zinc-300 tabular-nums">
                                      {formatAccountingMoney(row.amountInCurrency ?? 0, {
                                        decimals: 4,
                                      })}
                                    </span>
                                          </div>
                                      ) : (
                                          <>
                                            <div className="w-24 shrink-0 text-right">
                                      <span
                                          className="inline-flex items-center rounded-md border border-white/[0.07] px-2 py-0.5 font-data text-[11px] text-zinc-300 tabular-nums"
                                          style={{
                                            backgroundImage:
                                                "linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0.015))",
                                            boxShadow:
                                                "inset 0 1px 0 rgba(255,255,255,0.03)",
                                          }}
                                      >
                                        <span className="mr-1.5 text-[8px] text-amber-200/70">
                                          ◆
                                        </span>
                                        {formatNumber(row.purchasedShares, {
                                          decimals: 6,
                                        })}
                                      </span>
                                            </div>

                                            {showCurrentShares && (
                                                <div className="w-20 shrink-0 text-right">
                                        <span
                                            className="inline-flex items-center rounded-md border border-white/[0.07] px-2 py-0.5 font-data text-[11px] text-zinc-300 tabular-nums"
                                            style={{
                                              backgroundImage:
                                                  "linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0.015))",
                                              boxShadow:
                                                  "inset 0 1px 0 rgba(255,255,255,0.03)",
                                            }}
                                        >
                                          <svg
                                              className="mr-1.5"
                                              width="8"
                                              height="8"
                                              viewBox="0 0 8 8"
                                              fill="none"
                                              xmlns="http://www.w3.org/2000/svg"
                                          >
                                            <path
                                                d="M4 0.5L7.5 4L4 7.5L0.5 4L4 0.5Z"
                                                fill="#7C83B8"
                                            />
                                          </svg>
                                          {formatNumber(row.currentShares, {
                                            decimals: 6,
                                          })}
                                        </span>
                                                </div>
                                            )}
                                          </>
                                      )}

                                      {isTradeTab && (
                                          <div className="w-24 shrink-0 text-right hidden md:block">
                                            <p className="font-data text-[12px] text-zinc-300 tabular-nums">
                                              {formatTransactionMoney(row.pricePerShare, row.currency ?? null, row.unit)}
                                            </p>
                                          </div>
                                      )}
                                      {isDividendTab && (
                                          <div className="w-24 shrink-0 text-right hidden md:block">
                                            <p className="font-data text-[12px] text-zinc-300 tabular-nums">
                                              {formatTransactionMoney(row.amountInCurrency ?? 0, row.currency ?? null, row.unit)}
                                            </p>
                                          </div>
                                      )}
                                      {isSplitTab && (
                                          <div className="w-24 shrink-0 text-right hidden md:block">
                                            <p className="font-data text-[12px] text-zinc-300 tabular-nums">
                                              {row.purchasedShares.toFixed(1)}:1
                                            </p>
                                          </div>
                                      )}
                                      {isTradeTab && (
                                          <div className="w-28 shrink-0 text-right hidden lg:block">
                                            <p className="font-data text-[12px] font-medium text-zinc-100 tabular-nums">
                                              {rowSummaryValue(row)}
                                            </p>
                                          </div>
                                      )}
                                      {isTradeTab && (
                                          <div className="w-20 shrink-0 text-right hidden sm:block">
                                            <p className="font-data text-[12px] text-zinc-500 tabular-nums">
                                              {formatAccountingMoney(row.fees)}
                                            </p>
                                          </div>
                                      )}
                                      <div className="flex-1 min-w-[120px] hidden lg:block">
                                        <p className="truncate font-ui text-[11px] text-zinc-600">
                                          {row.notes || "—"}
                                        </p>
                                      </div>
                                    </div>
                                  </motion.div>
                              );
                            })}
                        </AnimatePresence>
                    ) : (
                        <div className="flex min-h-[360px] items-center justify-center text-center">
                          <div className="animate-[pageEnter_300ms_cubic-bezier(0.22,1,0.36,1)_both]">
                            <p className="font-ui text-sm font-medium text-zinc-300">
                              No {activeTab.toLowerCase()} yet
                            </p>
                            <p className="mt-2 font-ui text-xs text-zinc-600">
                            New activity will appear here after it is added.
                            </p>
                          </div>
                        </div>
                    )}
                    </div>
                </div>
              </div>
            </div>

            {/* TABLE-MATCHED FLOATING ACTION BAR (Safely outside overflow-hidden) */}
            <AnimatePresence>
              {selectedIds.length > 0 && (
                  <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50">
                    <motion.div
                        layout
                        initial={{ opacity: 0, y: 14, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.97 }}
                        transition={{ type: "spring", stiffness: 420, damping: 28 }}
                        className="flex items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950 px-3.5 py-1.5 shadow-2xl"
                        style={{
                          boxShadow:
                              "0 1px 0 rgba(255,255,255,0.03) inset, 0 16px 36px -12px rgba(0,0,0,0.85)",
                        }}
                    >
                      <div className="flex items-center gap-2 pr-3 border-r border-zinc-800/60">
                    <span className="relative flex h-2 w-2 items-center justify-center">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber-400" />
                    </span>
                        <div className="flex items-center gap-1 font-ui text-xs">
                          <AnimatedCounter value={selectedIds.length} />
                          <span className="text-zinc-500 font-normal">selected</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {selectedIds.length === 1 && (
                            <button
                                type="button"
                                onClick={() => {
                                  const record = records.find(
                                      (r) => r.id === selectedIds[0],
                                  );
                                  if (record) onEditTransaction(record);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-ui text-xs font-medium text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100 transition-colors"
                            >
                              <Pencil className="h-3 w-3 text-zinc-400" />
                              Edit
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => handleRemove(selectedIds)}
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-ui text-xs font-medium text-rose-400 hover:bg-rose-950/40 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>

                        <ZantheaTooltip content="Deselect all">
                          <button
                              type="button"
                              onClick={() => setSelectedIds([])}
                              className="ml-1 p-1 text-zinc-500 hover:text-zinc-300 transition-colors"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </ZantheaTooltip>
                      </div>
                    </motion.div>
                  </div>
              )}
            </AnimatePresence>
          </>
      )}
    </PageShell>
  );
}
