import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { Divider } from "@/components/shared/Divider";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageShell } from "@/components/shared/PageShell";
import { CenteredState } from "@/components/shared/CenteredState";
import { ScrollFade } from "@/components/shared/ScrollFade";
import { SegmentedToggle } from "@/components/shared/SegmentedToggle";
import { getPositions, getCanonicalPortfolioId, adaptPosition } from "@/lib/positionService";
import { normalizeError } from "@/lib/appError";
import { getDashboard } from "@/api/portfolios";
import { getAllocationColor, blendColors } from "@/lib/allocationColorService";
import type { CurrencyCode, MoneyUnit } from "@/types";
import {
  formatAccountingMoney,
  formatMarketMoney,
  formatPercent,
  formatShares,
} from "@/lib/format";
import { AssetLogo } from "./AssetLogo";
import type { Position } from "@/types";
import type { AssetRef } from "@/types";

type AssetType = "asset-type" | "ticker";
type ValueType = "cost-basis" | "market-value";

function lighten(hex: string, amt: number): string {
  const h = hex.replace("#", "");
  const mix = (c: number) =>
      Math.round(c + (255 - c) * amt)
          .toString(16)
          .padStart(2, "0");
  return `#${mix(parseInt(h.slice(0, 2), 16))}${mix(parseInt(h.slice(2, 4), 16))}${mix(
      parseInt(h.slice(4, 6), 16),
  )}`;
}

function SectionHeader({ title, meta }: { title: string; meta?: string }) {
  return (
      <div className="flex items-center justify-between px-5 py-2.5 border-b border-zinc-800/40">
        <h3 className="font-ui text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-600">
          {title}
        </h3>
        {meta && (
            <span className="font-ui text-[9px] uppercase tracking-[0.18em] text-zinc-600">
          {meta}
        </span>
        )}
      </div>
  );
}

function GainCellTd({ value, percent, currency, unit }: { value: number; percent: number; currency: CurrencyCode | null; unit: MoneyUnit | null }) {
  const positive = value > 0;
  const color = positive
      ? "text-emerald-500"
      : value < 0
          ? "text-rose-500"
          : "text-zinc-400";
  return (
      <td
          className={`px-3 text-right font-data tabular-nums ${color} transition-colors duration-200 group-hover:bg-white/[0.03]`}
      >
        <div>{formatMarketMoney(value, currency, unit ?? "Standard", { sign: "always" })}</div>
        <div className="text-[11px] opacity-75">
          {formatPercent(percent, { sign: "always" })}
        </div>
      </td>
  );
}

function DualValueTd({
                       primary,
                       secondary,
                     }: {
  primary: string;
  secondary?: string;
}) {
  return (
      <td className="px-3 text-right font-data tabular-nums transition-colors duration-200 group-hover:bg-white/[0.03]">
        <div className="text-zinc-100">{primary}</div>
        {secondary && (
            <div className="text-[11px] text-zinc-500">{secondary}</div>
        )}
      </td>
  );
}

function positionToAllocationRow(
    position: Position,
    totalMarketValue: number,
    totalCostBasis: number,
    valueType: ValueType,
) {
  const total =
      valueType === "market-value" ? totalMarketValue : totalCostBasis;
  const value =
      valueType === "market-value" ? position.market_value : position.cost_basis;
  const percentageNum = total > 0 && value != null ? (value / total) * 100 : 0;

  return {
    id: position.asset_id,
    ticker: position.asset_id,
    fullName: position.name,
    assetType: position.asset_type,
    positions: position.shares,
    weight: percentageNum,
    costBasis: position.cost_basis,
    marketValue: position.market_value,
    gain: position.unrealized_gain,
    gainPercent: position.unrealized_gain_percent,
    dayGain: position.day_change,
    dayGainPercent: position.day_change_percent,
    avgCost: position.average_cost,
    currentPrice: position.current_price,
    currency: position.source_currency,
    unit: position.source_unit,
    dividends: 0,
    fees: 0,
    trailingDividends: 0,
    trailingPerShare: 0,
    yield_: 0,
    yieldOnCost: 0,
  } as const;
}

const LIST_ROW_ENTER_KEYFRAMES = `
@keyframes allocationRowEnter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
`;

const ENTER_ANIMATION = "allocationRowEnter";
const ENTER_DURATION = "320ms";
const ENTER_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function AllocationPage() {
  const [assetView, setAssetView] = useState<AssetType>("asset-type");
  const [valueType, setValueType] = useState<ValueType>("market-value");
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [cashBalance, setCashBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestGenerationRef = useRef(0);
  const isTransitioningRef = useRef(false);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const styleId = "allocation-row-transition-keyframes";
    if (typeof document !== "undefined" && !document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = LIST_ROW_ENTER_KEYFRAMES;
      document.head.appendChild(style);
    }
  }, []);

  const handleAssetViewChange = (next: AssetType) => {
    if (next === assetView) return;

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }

    isTransitioningRef.current = true;
    setAssetView(next);

    transitionTimerRef.current = window.setTimeout(() => {
      isTransitioningRef.current = false;
      transitionTimerRef.current = null;
    }, 360);
  };

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const portfolioId = await getCanonicalPortfolioId();
        if (cancelled) return;
        if (portfolioId === null) {
          setLoading(false);
          return;
        }

        const dashboard = await getDashboard(portfolioId);
        if (cancelled) return;
        const positionsData = dashboard.positions.map(adaptPosition);
        if (cancelled) return;
        setPositions(positionsData);
        setCashBalance(dashboard.cash_balance ?? null);
        setLoading(false);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          console.error("[ALLOCATION METRICS] load_failed:", err);
          setLoading(false);
          const norm = normalizeError(err, { operation: "positions" });
          setError(norm.userMessage);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handler = () => {
      const generation = ++requestGenerationRef.current;
      let cancelled = false;

      async function refresh() {
        try {
          const portfolioId = await getCanonicalPortfolioId();
          if (cancelled) return;
          if (portfolioId === null) {
            setLoading(false);
            return;
          }

          const [positionsData, dashboard] = await Promise.all([
            getPositions(portfolioId),
            getDashboard(portfolioId),
          ]);
          if (cancelled) return;
          if (generation !== requestGenerationRef.current) return;

          setPositions(positionsData);
          setCashBalance(dashboard.cash_balance ?? null);
          setLoading(false);
          setError(null);
         } catch (err) {
          if (!cancelled && generation === requestGenerationRef.current) {
            console.error("[ALLOCATION REFRESH] load_failed:", err);
            const norm = normalizeError(err, { operation: "positions" });
            setError(norm.userMessage);
          }
        }
      }

      refresh();

      return () => {
        cancelled = true;
      };
    };

    window.addEventListener("transactions-changed", handler as EventListener);
    return () =>
        window.removeEventListener(
            "transactions-changed",
            handler as EventListener,
        );
  }, []);

  const totalMarketValue = positions.reduce(
      (sum, p) => sum + (p.market_value ?? 0),
      0,
  );
  const totalCostBasis = positions.reduce((sum, p) => sum + p.cost_basis, 0);
  // Net liquid value = holdings market value + available cash (cash slice only appears when positive).
  // This is NOT the canonical portfolio_value (which = total_value = holdings only).
  const netLiquidValue =
      cashBalance == null ? null : totalMarketValue + cashBalance;

  const processedData =
      assetView === "asset-type"
          ? positions.reduce((acc, pos) => {
            const value =
                valueType === "market-value"
                    ? (pos.market_value ?? 0)
                    : pos.cost_basis;
            const existing = acc.find((d) => d.name === pos.asset_type);
            if (existing) {
              existing.value += value;
              existing.items.push(pos);
            } else {
              acc.push({
                name: pos.asset_type,
                value: value,
                items: [pos],
              });
            }
            return acc;
          }, [] as any[])
          : positions.map((pos) => ({
            name: pos.asset_id,
            value:
                valueType === "market-value"
                    ? (pos.market_value ?? 0)
                    : pos.cost_basis,
            items: [pos],
          }));

  if (cashBalance != null && cashBalance > 0 && valueType === "market-value") {
    processedData.push({
      name: "Cash",
      value: cashBalance,
      items: [],
    });
  }

  const toneByName: Record<string, string> = {};
  const hiToneByName: Record<string, string> = {};
  processedData.forEach((d) => {
    const base =
        assetView === "ticker"
            ? getAllocationColor(d.name)
            : blendColors(d.items.map((p: any) => getAllocationColor(p.asset_id)));
    toneByName[d.name] = base;
    hiToneByName[d.name] = lighten(base, 0.18);
  });

  const listData = [...processedData].sort((a, b) => b.value - a.value);
  const sortedProcessedData = [...processedData].sort(
      (a, b) => b.value - a.value,
  );

  const hoveredItem = hoveredSlice
      ? listData.find((item) => item.name === hoveredSlice)
      : null;
  const hoveredTotal =
      valueType === "market-value" ? (netLiquidValue ?? totalMarketValue) : totalCostBasis;
  const hoveredPercentage =
      hoveredItem && hoveredTotal > 0
          ? (hoveredItem.value / hoveredTotal) * 100
          : 0;
  const hoveredName = hoveredItem?.name ?? "";
  const hoveredValue = hoveredItem?.value ?? 0;

  const header = (
      <PageHeader
          title="Allocation"
          subtitle="Portfolio composition"
          right={
            (loading || error) ? undefined : (
                <div className="flex items-center gap-3">
                  <SegmentedToggle
                      radius="default"
                      options={[
                        { value: "asset-type", label: "Asset type" },
                        { value: "ticker", label: "Ticker" },
                      ]}
                      value={assetView}
                      onChange={handleAssetViewChange}
                  />
                  <div className="h-5 w-px bg-zinc-800/40" />
                  <SegmentedToggle
                      radius="default"
                      options={[
                        { value: "cost-basis", label: "Cost basis" },
                        { value: "market-value", label: "Market value" },
                      ]}
                      value={valueType}
                      onChange={setValueType}
                  />
                </div>
            )
          }
          bottom={<Divider />}
      />
  );

  return (
      <PageShell header={header}>
        {loading ? (
            <CenteredState>
              <LoadingState />
            </CenteredState>
        ) : error ? (
            <CenteredState>
              <div className="text-center">
                <p className="font-ui text-lg font-semibold text-rose-400">
                  Failed to load allocation
                </p>
                <p className="mt-2 text-sm text-zinc-500">{error}</p>
              </div>
            </CenteredState>
        ) : positions.length === 0 ? (
            <CenteredState>
              <div className="text-center">
                <p className="font-ui text-lg font-semibold text-zinc-400">
                  No positions yet
                </p>
                <p className="mt-2 text-sm text-zinc-500">
                  Add positions to see your portfolio allocation here.
                </p>
              </div>
            </CenteredState>
        ) : (
            <div className="min-h-0 flex-1">
              <div className="min-h-0 flex-1 px-5 sm:px-7 pb-5 sm:pb-7 w-11/12 mx-auto">
                {/* Donut + holdings card */}
                <motion.div
                    className="mb-6"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.42,
                      ease: [0.22, 1, 0.36, 1],
                      delay: 0.1,
                    }}
                >
                  <div className="overflow-hidden rounded-xl border border-zinc-800/40 bg-zinc-900/20 relative transition-colors duration-200 hover:bg-zinc-900/30">
                    <div className="grid grid-cols-1 lg:grid-cols-12 relative">
                      <div className="relative flex min-h-0 items-center justify-center p-8 sm:p-10 lg:col-span-5 lg:min-h-full lg:border-r lg:border-zinc-800/40">
                        <div className="relative h-[360px] w-[360px] sm:h-[390px] sm:w-[390px]">
                          <div className="relative z-10 h-full w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                    data={sortedProcessedData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius="62%"
                                    outerRadius="100%"
                                    stroke="#09090b"
                                    strokeWidth={0}
                                    paddingAngle={processedData.length > 1 ? 1.4 : 0}
                                    dataKey="value"
                                    animationDuration={750}
                                    animationEasing="ease-out"
                                    animationBegin={0}
                                    isAnimationActive={true}
                                    onMouseEnter={(_, index) =>
                                        setHoveredSlice(sortedProcessedData[index].name)
                                    }
                                    onMouseLeave={() => setHoveredSlice(null)}
                                >
                                  {sortedProcessedData.map((entry) => {
                                    const isHovered = hoveredSlice === entry.name;
                                    const isActive =
                                        hoveredSlice === null || isHovered;
                                    const baseTone = toneByName[entry.name];
                                    const hiTone = hiToneByName[entry.name];
                                    return (
                                        <Cell
                                            key={`cell-${entry.name}`}
                                            fill={isHovered ? hiTone : baseTone}
                                            opacity={isActive ? 1 : 0.45}
                                            style={{
                                              transition:
                                                  "opacity 0.2s ease-out, fill 0.2s ease-out",
                                            }}
                                        />
                                    );
                                  })}
                                </Pie>
                              </PieChart>
                            </ResponsiveContainer>
                          </div>

                          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center z-20 px-4">
                            <div
                                className={`transition-all duration-200 ease-out absolute inset-0 flex flex-col items-center justify-center ${hoveredItem ? "opacity-0 scale-95" : "opacity-100 scale-100"}`}
                            >
              <p className="font-ui text-[11px] uppercase tracking-[0.24em] text-zinc-600 mb-1.5">
                                {valueType === "market-value"
                                    ? cashBalance != null && cashBalance > 0
                                        ? "Net liquid value"
                                        : "Market value"
                                    : "Cost basis"}
                            </p>
                              <p className="font-display text-2xl sm:text-3xl font-light leading-none tracking-tight text-zinc-50 tabular-nums whitespace-nowrap">
                                {formatAccountingMoney(hoveredTotal, {
                                  compact: true,
                                })}
                              </p>
                            </div>
                            <div
                                className={`transition-all duration-200 ease-out absolute inset-0 flex flex-col items-center justify-center ${hoveredItem ? "opacity-100 scale-100" : "opacity-0 scale-95"}`}
                            >
                              <div
                                  key={hoveredSlice ?? "default"}
                                  className="flex flex-col items-center"
                              >
                                <p
                                    className="font-ui text-[10px] uppercase tracking-[0.18em] text-zinc-400 truncate max-w-[120px] sm:max-w-[160px]"
                                    style={{
                                      animation: "readoutIn 150ms ease-out 0ms both",
                                    }}
                                >
                                  {hoveredName}
                                </p>
                                <p
                                    className="font-display text-2xl sm:text-3xl font-light leading-none tracking-tight text-zinc-50 tabular-nums mt-1.5 whitespace-nowrap"
                                    style={{
                                      animation: "readoutIn 170ms ease-out 15ms both",
                                    }}
                                >
                                  {formatAccountingMoney(hoveredValue, {
                                    compact: true,
                                  })}
                                </p>
                                <p
                                    className="mt-1 font-data text-[11px] tabular-nums text-zinc-500"
                                    style={{
                                      animation: "readoutIn 180ms ease-out 30ms both",
                                    }}
                                >
                                  {formatPercent(hoveredPercentage, { decimals: 1 })}
                                </p>
                              </div>
                            </div>
                          </div>

                          <style>{`
                        @keyframes readoutIn {
                          from {
                            opacity: 0;
                            transform: translateY(2px);
                          }
                          to {
                            opacity: 1;
                            transform: translateY(0);
                          }
                        }
                      `}</style>
                        </div>
                      </div>

                      <div className="flex min-h-0 flex-col lg:col-span-7">
                        <SectionHeader
                            title={
                              assetView === "asset-type" ? "Asset class" : "Holdings"
                            }
                            meta="Ranked by weight"
                        />

                        <ScrollFade
                            className="flex min-h-0 flex-1 flex-col"
                             innerClassName="overflow-y-auto overflow-x-hidden overscroll-auto"
                        >
                          {listData.map((item, index) => {
                            const total =
                                valueType === "market-value"
                                    ? totalMarketValue
                                    : totalCostBasis;
                            const displayValue = item.value;
                            const percentageNum =
                                total > 0 ? (displayValue / total) * 100 : 0;
                            const isHovered = hoveredSlice === item.name;
                            const isActive = hoveredSlice === null || isHovered;
                            const tone = isHovered
                                ? hiToneByName[item.name]
                                : toneByName[item.name];
                            const itemKey = `${assetView}:${item.name}`;
                            const isEntering = isTransitioningRef.current;
                            const delay = Math.min(index, 8) * 28;
                            const enterStyle = isEntering
                                ? {
                                  animationName: ENTER_ANIMATION,
                                  animationDuration: ENTER_DURATION,
                                  animationTimingFunction: ENTER_EASE,
                                  animationFillMode: "both",
                                  animationDelay: `${delay}ms`,
                                }
                                : undefined;

                            return (
                                <div
                                    key={itemKey}
                                    onMouseEnter={() => setHoveredSlice(item.name)}
                                    onMouseLeave={() => setHoveredSlice(null)}
                                    className="relative flex items-center justify-between gap-2.5 px-5 py-2 border-t border-zinc-800/30 transition-colors duration-150"
                                    style={{
                                      opacity: isActive ? 1 : 0.75,
                                      backgroundColor: isHovered
                                          ? "rgba(255,255,255,0.03)"
                                          : "transparent",
                                      ...enterStyle,
                                    }}
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-200"
                                  style={{ backgroundColor: tone }}
                              />
                                    <p
                                        className={`truncate font-ui text-[12px] transition-colors duration-200 ${isHovered ? "text-zinc-50" : "text-zinc-300"}`}
                                    >
                                      {item.name}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0 leading-tight">
                                    <p
                                        className={`font-data text-[13px] tabular-nums transition-colors duration-200 ${isHovered ? "text-zinc-50" : "text-zinc-200"}`}
                                    >
                                      {formatAccountingMoney(displayValue, {
                                        decimals: 2,
                                      })}
                                    </p>
                                    <p
                                        className={`font-data text-[10px] tabular-nums transition-colors duration-200 ${isHovered ? "text-zinc-400" : "text-zinc-500"}`}
                                    >
                                      {formatPercent(percentageNum, { decimals: 1 })}
                                    </p>
                                  </div>

                                  <div className="absolute inset-x-0 bottom-0 h-px bg-zinc-800/40">
                                    <div
                                        className="h-px transition-all duration-700 ease-out"
                                        style={{
                                          width: `${Math.min(percentageNum, 100)}%`,
                                          background: `linear-gradient(to right, transparent, ${tone} 85%, ${tone})`,
                                          opacity: isHovered ? 1 : 0.5,
                                        }}
                                    />
                                  </div>
                                </div>
                            );
                          })}
                        </ScrollFade>
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Positions table card */}
                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.42,
                      ease: [0.22, 1, 0.36, 1],
                      delay: 0.15,
                    }}
                >
                  <div className="rounded-xl border border-zinc-800/40 bg-zinc-900/20 overflow-hidden transition-colors duration-200 hover:bg-zinc-900/30">
                    <SectionHeader
                        title={`Positions · ${positions.length} ${positions.length === 1 ? "holding" : "holdings"}`}
                        meta="Detailed breakdown"
                    />

                    <ScrollFade
                        className="min-h-0 flex-1"
                         innerClassName=""
                    >
                      <table className="w-full min-w-max border-collapse text-xs">
                        <thead className="sticky top-0 z-20 backdrop-blur-md">
                        <tr className="[&>th]:whitespace-nowrap [&>th]:px-4 [&>th]:py-2 [&>th]:text-right [&>th]:font-ui [&>th]:text-[9px] [&>th]:font-medium [&>th]:uppercase [&>th]:tracking-[0.16em] [&>th]:text-zinc-600 [&>th]:border-b [&>th]:border-zinc-800/40">
                          <th className="!text-left">Position</th>
                          <th>Day's gain</th>
                          <th>Shares</th>
                          <th>Lots</th>
                          <th>Invested</th>
                          <th>Market value</th>
                          <th>Unrealized gain</th>
                        </tr>
                        </thead>

                        <tbody>
                        {positions.map((position) => {
                          const row = positionToAllocationRow(
                              position,
                              totalMarketValue,
                              totalCostBasis,
                              valueType,
                          );
                          const isHovered = hoveredRowId === position.asset_id;

                          return (
                              <tr
                                  key={position.asset_id}
                                  onMouseEnter={() =>
                                      setHoveredRowId(position.asset_id)
                                  }
                                  onMouseLeave={() => setHoveredRowId(null)}
                                  className={`group relative [&>td]:whitespace-nowrap [&>td]:border-b [&>td]:border-zinc-800/30 [&>td]:py-2 ${isHovered ? "[&>td]:bg-white/[0.03]" : ""}`}
                              >
                                <td className="sticky left-0 z-10 px-3 py-2 text-left transition-colors duration-200 group-hover:bg-white/[0.03] relative">
                                  <div className="flex items-center gap-2.5">
                                    <AssetLogo
                                        asset={
                                          {
                                            ticker: position.asset_id,
                                            name: position.name,
                                            asset_type: position.asset_type,
                                            logo_url: position.logo_url,
                                          } as AssetRef
                                        }
                                        size={26}
                                    />
                                    <div className="min-w-0">
                                      <p className="font-data text-[13px] text-zinc-100">
                                        {position.asset_id}
                                      </p>
                                      <p className="font-ui text-[11px] text-zinc-500 truncate max-w-[180px]">
                                        {position.name}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <GainCellTd
                                    value={row.dayGain}
                                    percent={row.dayGainPercent}
                                    currency={row.currency}
                                    unit={row.unit}
                                />

                                <td className="px-3 text-right font-data text-[13px] text-zinc-300 tabular-nums transition-colors duration-200 group-hover:bg-white/[0.03]">
                                  {formatShares(position.shares)}
                                </td>
                                <td className="px-3 text-right font-data text-[11px] text-zinc-500 tabular-nums transition-colors duration-200 group-hover:bg-white/[0.03]">
                                  {position.lots}
                                </td>

                                <DualValueTd
                                    primary={formatAccountingMoney(position.cost_basis)}
                                    secondary={formatAccountingMoney(
                                        position.average_cost,
                                    )}
                                />
                                <DualValueTd
                                    primary={formatAccountingMoney(
                                        position.market_value ?? 0,
                                    )}
                                    secondary={formatMarketMoney(
                                        position.current_price,
                                        position.source_currency,
                                        position.source_unit ?? "Standard",
                                    )}
                                />

                                <td
                                    className={`px-3 text-right font-data tabular-nums ${position.unrealized_gain > 0 ? "text-emerald-500" : position.unrealized_gain < 0 ? "text-rose-500" : "text-zinc-400"} transition-colors duration-200 group-hover:bg-white/[0.03]`}
                                >
                                  <div>
                                    {formatAccountingMoney(position.unrealized_gain, {
                                      sign: "always",
                                    })}
                                  </div>
                                  <div className="text-[11px] opacity-75">
                                    {formatPercent(position.unrealized_gain_percent, {
                                      sign: "always",
                                    })}
                                  </div>
                                </td>
                              </tr>
                          );
                        })}
                        {cashBalance != null && cashBalance > 0 && (
                            <tr
                                onMouseEnter={() => setHoveredRowId("cash")}
                                onMouseLeave={() => setHoveredRowId(null)}
                                className="group relative [&>td]:whitespace-nowrap [&>td]:border-b [&>td]:border-zinc-800/30 [&>td]:py-2"
                            >
                              <td className="sticky left-0 z-10 bg-zinc-900/80 px-3 py-2 text-left transition-colors duration-200 group-hover:bg-zinc-800/70 relative">
                                <div className="flex items-center gap-2.5">
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-500" />
                                  <div className="min-w-0">
                                    <p className="font-data text-[13px] text-zinc-100">
                                      Cash
                                    </p>
                                    <p className="font-ui text-[11px] text-zinc-500">
                                      Portfolio cash balance
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 text-right font-data text-[13px] text-zinc-500 tabular-nums transition-colors duration-200 group-hover:bg-white/[0.03]">
                                —
                              </td>
                              <td className="px-3 text-right font-data text-[13px] text-zinc-500 tabular-nums transition-colors duration-200 group-hover:bg-white/[0.03]">
                                —
                              </td>
                              <td className="px-3 text-right font-data text-[11px] text-zinc-500 tabular-nums transition-colors duration-200 group-hover:bg-white/[0.03]">
                                —
                              </td>
                              <DualValueTd
                                  primary={formatAccountingMoney(cashBalance)}
                              />
                              <DualValueTd
                                  primary={formatAccountingMoney(cashBalance)}
                              />
                              <GainCellTd
                                  value={0}
                                  percent={0}
                                  currency={null}
                                  unit={null}
                              />
                            </tr>
                        )}
                        </tbody>
                      </table>
                    </ScrollFade>
                  </div>
                </motion.div>

                <div aria-hidden="true" className="h-20 shrink-0" />
              </div>
            </div>
        )}
      </PageShell>
  );
}