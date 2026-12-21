import { useState, useEffect, useRef, useCallback } from "react";
import { X, CirclePlus, CircleMinus, HandCoins, Scissors, ArrowDownToLine, ArrowUpFromLine, Trash2 } from "lucide-react";
import { searchAssets, getAssetDetails } from "@/lib/assetService";
import {
  formatAccountingMoney,
  formatTransactionMoney,
  getCurrencySymbol,
} from "@/lib/format";
import type { SearchableAsset, CurrencyCode, MoneyUnit } from "@/types";
import { ZantheaModal, type ZantheaModalRef } from "./ZantheaModal";
import { ZantheaTooltip } from "./shared/ZantheaTooltip";
import { formatExchangeName } from "@/lib/utils";
import { normalizeError } from "@/lib/appError";
import Scroll from "@/components/Scroll";
import { generateIdempotencyKey } from "@/api/client";
import { ApiError } from "@/api/client";
import {
  loadPendingSubmissions,
  savePendingSubmission,
  updateLotStatus,
  removePendingSubmission,
  createPendingSubmission,
} from "@/lib/transactionSubmissionStore";

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: TransactionData) => void;
  initialData?: TransactionData | null;
  initialAsset?: SearchableAsset | null;
  mode?: "add" | "edit";
  onNotification?: (notification: { type: "success" | "error" | "info"; message: string } | null) => void;
  currentShares?: number;
  portfolioId?: number | null;
}

export interface TransactionData {
  type: "purchase" | "sell" | "dividend" | "split" | "deposit" | "withdrawal";
  ticker: string;
  purchaseDate: string;
  pricePerShare: string;
  quantity: string;
  fees: string;
  notes: string;
  dividendAmount: string;
  dividendMode: "total" | "perShare";
  splitRatio: string;
  assetId?: number | null;
  provider?: string;
  providerId?: string;
  currency?: CurrencyCode | null;
  unit?: MoneyUnit | null;
  asset?: {
    name: string;
    assetType: SearchableAsset["type"];
    exchange: string;
  };
  idempotency_key?: string | null;
}

const emptyTransaction: TransactionData = {
  type: "purchase",
  ticker: "",
  purchaseDate: "",
  pricePerShare: "",
  quantity: "",
  fees: "0",
  notes: "",
  dividendAmount: "",
  dividendMode: "total",
  splitRatio: "",
};

function getTodayDateInput(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface LotEntry {
  id: string;
  data: TransactionData;
  asset: SearchableAsset | null;
  idempotencyKey: string;
}

const TYPE_ICONS: Record<TransactionData["type"], React.ComponentType<{ className?: string }>> = {
  purchase: CirclePlus,
  sell: CircleMinus,
  dividend: HandCoins,
  split: Scissors,
  deposit: ArrowDownToLine,
  withdrawal: ArrowUpFromLine,
};

const TYPE_LABELS: Record<TransactionData["type"], string> = {
  purchase: "Purchase",
  sell: "Sell",
  dividend: "Dividend",
  split: "Split",
  deposit: "Deposit",
  withdrawal: "Withdrawal",
};

function getLotTotalValue(lot: LotEntry): string {
  if (lot.data.type === "dividend") {
    return formatTransactionMoney(
      parseFloat(lot.data.dividendAmount || "0"),
      lot.data.currency ?? null,
      lot.data.unit ?? "Standard",
    );
  }
  if (lot.data.type === "split") {
    return `${parseFloat(lot.data.splitRatio || "0").toFixed(0)}:1`;
  }
  if (lot.data.type === "deposit" || lot.data.type === "withdrawal") {
    return formatAccountingMoney(
      parseFloat(lot.data.pricePerShare || "0"),
      { decimals: 4 },
    );
  }
  const price = parseFloat(lot.data.pricePerShare || "0");
  const quantity = parseFloat(lot.data.quantity || "0");
  return formatTransactionMoney(price * quantity, lot.data.currency ?? null, lot.data.unit ?? "Standard");
}

export function TransactionModal({
                                    isOpen,
                                    onClose,
                                    onSubmit,
                                    initialData = null,
    initialAsset = null,
                                    mode = "add",
                                    onNotification,
                                    currentShares = 0,
                                    portfolioId = null,
                                  }: TransactionModalProps) {
  const [formData, setFormData] = useState<TransactionData>(emptyTransaction);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [assetQuery, setAssetQuery] = useState("");
  const [assetResults, setAssetResults] = useState<SearchableAsset[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<SearchableAsset | null>(null);
  const [isPriceLoading, setIsPriceLoading] = useState(false);
  const [multipleMode, setMultipleMode] = useState(false);
  const [lots, setLots] = useState<LotEntry[]>([]);
  const [animatingLotId, setAnimatingLotId] = useState<string | null>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const assetListRef = useRef<HTMLDivElement>(null);
  const [assetActiveIndex, setAssetActiveIndex] = useState(0);
  const priceRequestRef = useRef(0);
  const modalRef = useRef<ZantheaModalRef>(null);

  const isPurchaseOrSell = formData.type === "purchase" || formData.type === "sell";
  const isDividend = formData.type === "dividend";
  const isSplit = formData.type === "split";
  const isCash = formData.type === "deposit" || formData.type === "withdrawal";

  useEffect(() => {
    if (isOpen) {
      const defaultData =
          mode === "add" && (!initialData || Object.keys(initialData).length === 0)
              ? { ...emptyTransaction, type: "purchase" as const, purchaseDate: getTodayDateInput(), quantity: "1", fees: "0" }
              : initialData ?? emptyTransaction;
      setFormData(defaultData);
      setIsSubmitting(false);
      setAssetResults([]);
      setIsPriceLoading(false);
      priceRequestRef.current = 0;
      if (mode === "edit" && defaultData.provider && defaultData.providerId && defaultData.ticker) {
        setSelectedAsset({
          id: null,
          ticker: defaultData.ticker,
          name: defaultData.asset?.name ?? defaultData.ticker,
          type: defaultData.asset?.assetType ?? "Other",
          exchange: defaultData.asset?.exchange ?? "",
          price: 0,
          change24h: 0,
          provider: defaultData.provider,
          providerId: defaultData.providerId,
        });
        setAssetQuery(defaultData.ticker);
        setFormData((prev) => ({
          ...prev,
          ticker: defaultData.ticker,
          provider: defaultData.provider,
          providerId: defaultData.providerId,
          assetId: null,
        }));
      } else if (mode === "add" && initialAsset) {
        setSelectedAsset(initialAsset);
        setAssetQuery(initialAsset.ticker);
        setFormData((prev) => ({
          ...prev,
          ticker: initialAsset.ticker,
          provider: initialAsset.provider ?? "",
          providerId: initialAsset.providerId ?? "",
          assetId: initialAsset.id ?? null,
        }));
      } else {
        setSelectedAsset(null);
        setAssetQuery(defaultData.ticker || "");
      }
    }
  }, [isOpen, initialData, initialAsset, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const pending = loadPendingSubmissions(portfolioId ?? null);
    const active = pending.find((submission) => submission.status !== "completed") ?? null;
    if (active && lots.length === 0) {
      const restoredLots = active.lots.map((lot) => ({
        id: lot.lotId,
        data: lot.payload,
        asset: null,
        idempotencyKey: lot.idempotencyKey,
      }));
      setLots(restoredLots);
      setSubmittedLotIds(new Set(active.lots.filter((lot) => lot.status === "confirmed").map((lot) => lot.lotId)));
      setPendingSubmissionId(active.submissionId);
      setMultipleMode(true);
    }
  }, [isOpen, portfolioId]);

  useEffect(() => {
    const list = assetListRef.current;
    if (!list) return;
    const activeEl = list.children[assetActiveIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [assetActiveIndex]);

   useEffect(() => {
    if (!isOpen) return;
    if (mode !== "add") return;
    if (!selectedAsset) return;
    if (formData.type !== "purchase" && formData.type !== "sell") return;
    if (formData.pricePerShare !== "") return;

    const requestId = ++priceRequestRef.current;
    setIsPriceLoading(true);

    getAssetDetails(
        selectedAsset.ticker,
        selectedAsset.id ?? null,
        "1D",
        selectedAsset.provider || "",
        selectedAsset.providerId || "",
        selectedAsset.type || "",
        selectedAsset.name,
    )
        .then((details) => {
          if (requestId !== priceRequestRef.current) return;
          const price = details?.current_price ?? details?.quote?.price ?? null;
          if (price != null && price > 0) {
            setFormData((prev) => {
              if (prev.pricePerShare !== "") return prev;
              return { ...prev, pricePerShare: String(price) };
            });
          }
          if (details?.currency != null) {
            setFormData((prev) => ({ ...prev, currency: details.currency }));
          }
          if (details?.unit != null) {
            setFormData((prev) => ({ ...prev, unit: details.unit }));
          }
        })
        .catch(() => {
          /* silent */
        })
        .finally(() => {
          if (requestId === priceRequestRef.current) {
            setIsPriceLoading(false);
          }
        });
  }, [isOpen, mode, selectedAsset, formData.type, formData.pricePerShare]);

  const resetForm = useCallback(() => {
    const next = { ...emptyTransaction, type: formData.type };
    if (formData.type === "purchase" || formData.type === "sell") {
      next.purchaseDate = getTodayDateInput();
      next.quantity = "1";
      next.fees = "0";
    }
    setFormData(next);
      setAssetQuery("");
      setAssetResults([]);
      setSelectedAsset(null);
      setSubmittedLotIds(new Set());
    setIsPriceLoading(false);
    priceRequestRef.current = 0;
  }, [formData.type]);

  const handleInputChange = (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleTypeChange = (
      type: "purchase" | "sell" | "dividend" | "split" | "deposit" | "withdrawal"
  ) => {
    setFormData((prev) => {
      const next = { ...prev, type };
      if (mode === "add" && (type === "purchase" || type === "sell")) {
        next.quantity = "1";
      }
      return next;
    });
  };

  const handleDividendModeChange = (mode: "total" | "perShare") => {
    setFormData((prev) => ({ ...prev, dividendMode: mode }));
  };

  const handleAssetSelect = (asset: SearchableAsset) => {
    setSelectedAsset(asset);
    setAssetQuery(asset.ticker);
    setAssetResults([]);
    setFormData((prev) => ({
      ...prev,
      ticker: asset.ticker,
      assetId: asset.id ?? null,
      provider: asset.provider ?? "",
      providerId: asset.providerId ?? "",
      pricePerShare: mode === "add" ? "" : prev.pricePerShare,
    }));
  };

  const handleAssetClick = (asset: SearchableAsset) => {
    handleAssetSelect(asset);
    assetInputRef.current?.blur();
  };

  const handleInputBlur = () => {
    setTimeout(() => {
      if (!selectedAsset) {
        setAssetResults([]);
      }
    }, 150);
  };

  const handleAssetKeyDown = async (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAssetActiveIndex((i) => Math.min(i + 1, assetResults.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setAssetActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();

      if (assetResults.length > 0 && assetActiveIndex < assetResults.length) {
        handleAssetSelect(assetResults[assetActiveIndex]);
        return;
      }

      const query = assetQuery.trim();
      if (!query) return;

      try {
        const results = await searchAssets(query);
        setAssetResults(results);
        setAssetActiveIndex(0);
      } finally {
      }
      return;
    }
    if (e.key === "Escape") {
      e.stopPropagation();
      setAssetResults([]);
      return;
    }
  };

  const buildSubmitData = useCallback((): TransactionData => {
    return {
      ...formData,
      assetId: selectedAsset ? selectedAsset.id ?? null : null,
      provider: selectedAsset?.provider ?? "",
      providerId: selectedAsset?.providerId ?? "",
      asset: selectedAsset
          ? {
            name: selectedAsset.name,
            assetType: selectedAsset.type,
            exchange: selectedAsset.exchange,
          }
          : undefined,
    };
  }, [formData, selectedAsset]);

  const validateForm = (): boolean => {
    if (!formData) return false;
    if (!formData.purchaseDate) return false;

    const isCash = formData.type === "deposit" || formData.type === "withdrawal";

    if (formData.type === "purchase" || formData.type === "sell") {
      const price = parseFloat(formData.pricePerShare);
      if (formData.pricePerShare === "" || isNaN(price) || price <= 0) return false;

      const quantity = parseFloat(formData.quantity);
      if (formData.quantity === "" || isNaN(quantity) || quantity <= 0) return false;
    }

    if (formData.type === "dividend") {
      const amount = parseFloat(formData.dividendAmount);
      if (formData.dividendAmount === "" || isNaN(amount) || amount <= 0) return false;
    }

    if (formData.type === "split") {
      const ratio = parseFloat(formData.splitRatio);
      if (formData.splitRatio === "" || isNaN(ratio) || ratio <= 0) return false;
    }

    if (isCash) {
      const amount = parseFloat(formData.pricePerShare);
      if (formData.pricePerShare === "" || isNaN(amount) || amount <= 0) return false;
    }

    if (formData.fees) {
      const fees = parseFloat(formData.fees);
      if (isNaN(fees) || fees < 0) return false;
    }

    return true;
  };

  const handleAddLot = () => {
    const submitData = buildSubmitData();
    const lotId = `${submitData.ticker}-${Date.now()}`;
    const lot: LotEntry = {
      id: lotId,
      data: submitData,
      asset: selectedAsset,
      idempotencyKey: generateIdempotencyKey(),
    };
    setLots((prev) => [lot, ...prev]);
    setAnimatingLotId(lotId);
    window.setTimeout(() => {
      setAnimatingLotId((current) => current === lotId ? null : current);
    }, 350);
    resetForm();
  };

  const [submittedLotIds, setSubmittedLotIds] = useState<Set<string>>(new Set());
  const [hasFailedBatch, setHasFailedBatch] = useState(false);
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);

  const handleCreateAll = async () => {
    if (lots.length === 0) return;

    const pendingLots = lots.filter((lot) => !submittedLotIds.has(lot.id));
    if (pendingLots.length === 0) return;

    const isRetry = hasFailedBatch;
    if (isRetry) {
      onNotification?.({
        type: "info",
        message: "Retrying remaining transactions. Previously submitted transactions will not be duplicated.",
      });
    }

    setIsSubmitting(true);

    const submissionId = pendingSubmissionId ?? `submission-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const submission = createPendingSubmission({
      submissionId,
      portfolioId: portfolioId ?? null,
      lots: lots.map((lot) => ({
        lotId: lot.id,
        idempotencyKey: lot.idempotencyKey,
        payload: lot.data,
        status: submittedLotIds.has(lot.id) ? "confirmed" : "pending",
      })),
    });

    const persisted = savePendingSubmission(submission);
    if (!persisted) {
      setIsSubmitting(false);
      onNotification?.({
        type: "error",
        message: "Could not save pending transaction state. Submission was not started.",
      });
      return;
    }
    setPendingSubmissionId(submissionId);

     try {
       for (const lot of pendingLots) {
         updateLotStatus(submissionId, lot.id, "submitting");
         await onSubmit({
           ...lot.data,
           idempotency_key: lot.idempotencyKey,
         } as TransactionData & { idempotency_key?: string });
         setSubmittedLotIds((prev) => new Set([...prev, lot.id]));
         updateLotStatus(submissionId, lot.id, "confirmed");
       }

      onNotification?.({
        type: "success",
        message: `${lots.length} transaction${lots.length > 1 ? "s" : ""} added successfully.`,
      });

      removePendingSubmission(submissionId);
      setLots([]);
      setSubmittedLotIds(new Set());
      setHasFailedBatch(false);
      setPendingSubmissionId(null);
      setMultipleMode(false);
      setIsSubmitting(false);
      modalRef.current?.close();
    } catch (err) {
      console.error("[TX-DEBUG] TransactionModal create-all error:", err);
      const norm = normalizeError(err, { operation: "add transaction" });
      // Mark the lot whose request failed as uncertain: the backend may have
      // committed it even though no success response was received.
      const failedLot = pendingLots.find((lot) => !submittedLotIds.has(lot.id));
      if (failedLot) {
        const definitiveRejection =
          err instanceof ApiError &&
          err.status >= 400 &&
          err.status < 500 &&
          err.status !== 408 &&
          err.status !== 429;
        updateLotStatus(submissionId, failedLot.id, definitiveRejection ? "failed" : "uncertain");
      }
      setHasFailedBatch(true);
      onNotification?.({
        type: "error",
        message: `${norm.userMessage} Some transactions may have been created. Click Create again to submit only the remaining ones.`,
      });
      setIsSubmitting(false);
    }
  };

   const handleClearLots = () => {
    if (pendingSubmissionId) {
      removePendingSubmission(pendingSubmissionId);
      setPendingSubmissionId(null);
    }
    setLots([]);
    setSubmittedLotIds(new Set());
};

  const handleDeleteLot = (lotId: string) => {
    setLots((prev) => prev.filter((lot) => lot.id !== lotId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      onNotification?.({ type: "error", message: "Please check your entries and try again." });
      return;
    }

    if (multipleMode && mode === "add") {
      handleAddLot();
      return;
    }

    setIsSubmitting(true);

    try {
      const submitData = buildSubmitData();
      await onSubmit(submitData);

      onNotification?.({
        type: "success",
        message:
            mode === "edit"
                ? "Transaction updated successfully."
                : "Transaction added successfully.",
      });

      setIsSubmitting(false);
      modalRef.current?.close();
    } catch (err) {
      console.error("[TX-DEBUG] TransactionModal submit error:", err);
      const norm = normalizeError(err, { operation: "save transaction" });
      onNotification?.({ type: "error", message: norm.userMessage });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderLotItem = (lot: LotEntry) => {
    const TypeIcon = TYPE_ICONS[lot.data.type];
    const typeLabel = TYPE_LABELS[lot.data.type];
    const totalValue = getLotTotalValue(lot);
    const isAnimating = animatingLotId === lot.id;

    return (
      <div
        key={lot.id}
        className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 transition-colors duration-150 hover:bg-white/[0.02] ${
          isAnimating ? "animate-lotEnter" : ""
        }`}
      >
        <ZantheaTooltip content={typeLabel}>
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-500">
            <TypeIcon className="h-3.5 w-3.5" />
          </span>
        </ZantheaTooltip>

        <div className="min-w-0 flex-1">
          <span className="text-[11px] font-medium text-zinc-200" style={{ fontFamily: "'Unbounded', sans-serif" }}>{lot.data.ticker}</span>
          <span className="ml-1.5 truncate text-[10px] text-zinc-600">{lot.asset?.name ?? lot.data.ticker}</span>
        </div>

        <div className="shrink-0 text-right">
          <span className="font-mono text-[11px] text-zinc-300 tabular-nums">{totalValue}</span>
        </div>

        <button
          type="button"
          onClick={() => handleDeleteLot(lot.id)}
          className="shrink-0 rounded p-0.5 text-zinc-600 transition-colors duration-150 hover:text-zinc-300"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    );
  };

  return (
    <ZantheaModal
            ref={modalRef}
            isOpen={isOpen}
            onClose={onClose}
            className={multipleMode ? "w-full max-w-[900px]" : "w-full max-w-[452px]"}
        >
        {/* Header */}
        <div className="px-5 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <h2 className="font-ui text-[15px] font-medium text-zinc-100 tracking-tight">
              {mode === "edit" ? "Edit transaction" : "Add transaction"}
            </h2>
            <ZantheaTooltip content="Close">
              <button
                  onClick={() => modalRef.current?.close()}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:text-zinc-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </ZantheaTooltip>
          </div>
        </div>

        {/* Expanded workspace */}
        <div className="flex">
          {/* Transaction column — fixed width */}
          <div className="w-[452px] shrink-0">
            <form onSubmit={handleSubmit} className="flex h-full flex-col">
              <Scroll className="min-h-0 flex-1 px-5 py-3">
                {/* Type Selector */}
                <div className="mb-3">
                  <label className="mb-1 block text-[12px] text-zinc-500">Type</label>
                  <div className="grid grid-cols-3 gap-[5px]">
                    {(["purchase", "sell", "dividend", "split", "deposit", "withdrawal"] as const).map((type) => {
                      const Icon = TYPE_ICONS[type];
                      return (
                          <button
                              key={type}
                              type="button"
                              onClick={() => handleTypeChange(type)}
                              className={`flex items-center justify-center gap-1.5 h-8 rounded-md border text-[11px] transition-all duration-150 ${
                                  formData.type === type
                                      ? "border-zinc-700/35 bg-zinc-800/35 text-zinc-200"
                                      : "border-zinc-800/20 bg-zinc-900/20 text-zinc-500 hover:bg-zinc-800/20 hover:text-zinc-300"
                              }`}
                          >
                            <Icon className="h-3 w-3" />
                            <span>{type.charAt(0).toUpperCase() + type.slice(1)}</span>
                          </button>
                      );
                    })}
                  </div>
                </div>

                {/* Asset Selector */}
                {!isCash && (
                    <div className="mb-3">
                      <label className="mb-1 block text-[12px] text-zinc-500">Asset</label>
                       <div className="relative">
                               <input
                                   ref={assetInputRef}
                                   type="text"
                                   value={selectedAsset ? selectedAsset.ticker : assetQuery}
                                   onChange={(e) => {
                                       const value = e.target.value;
                                       if (selectedAsset) {
                                           setSelectedAsset(null);
                                           setFormData((prev) => ({
                                               ...prev,
                                               ticker: "",
                                               assetId: null,
                                               provider: "",
                                               providerId: "",
                                           }));
                                       }
                                       setAssetQuery(value);
                                       setAssetResults([]);
                                   }}
                                   onBlur={handleInputBlur}
                                   onKeyDown={handleAssetKeyDown}
                                   placeholder="Search by name or ticker..."
                                   className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 px-2.5 pr-8 font-ui text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                               />
                               <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-600 text-xs">⌕</span>

                          {assetResults.length > 0 && !selectedAsset && (
                              <div
                                  ref={assetListRef}
                                  onMouseDown={(e) => e.preventDefault()}
                                  className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-zinc-800/60 bg-[#090909] py-1 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.5)] hide-scrollbar"
                              >
                                {assetResults.map((asset, idx) => (
                                    <button
                                        key={`${asset.ticker}-${asset.type}-${asset.providerId}`}
                                        type="button"
                                        onClick={() => handleAssetClick(asset)}
                                        className={`flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-all duration-150 ${
                                            idx === assetActiveIndex
                                              ? "bg-white/[0.04] text-zinc-200"
                                              : "text-zinc-500 hover:bg-white/[0.025]"
                                    }`}
                                    >
                                      <span className="font-mono text-[11px] font-medium text-zinc-400">
                                        {asset.ticker}
                                      </span>
                                      <span className="truncate text-[11px] text-zinc-600">
                                        {asset.name}
                                      </span>
                                      <span className="ml-auto rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[9px] text-zinc-600">
                                        {asset.type}
                                      </span>
                                    </button>
                                ))}
                              </div>
                          )}
                        </div>
                        {selectedAsset && (
                            <p className="mt-1 text-[10px] text-zinc-600">
                              {selectedAsset.name}
                              {selectedAsset.exchange ? ` · ${formatExchangeName(selectedAsset.exchange)}` : ""}
                            </p>
                        )}
                    </div>
                )}

                {/* Date + Price */}
                <div className="grid grid-cols-2 gap-[10px] mb-3">
                  <div>
                    <label className="mb-[6px] block text-[12px] text-zinc-500">Date</label>
                    <input
                        type="date"
                        name="purchaseDate"
                        value={formData.purchaseDate}
                        onChange={handleInputChange}
                        className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 px-2.5 font-ui text-xs text-zinc-100 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                    />
                  </div>
                  {isPurchaseOrSell && (
                      <div>
                        <label className="mb-[6px] block text-[12px] text-zinc-500">Price per share</label>
                        <div className="relative">
                           <span
                             className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 select-none"
                             aria-hidden="true"
                           >
                             {getCurrencySymbol(formData.currency ?? null)}
                           </span>
                           <input
                               type="number"
                               name="pricePerShare"
                               value={formData.pricePerShare}
                               onChange={handleInputChange}
                               placeholder="0.00"
                               step="any"
                               min="0"
                               className={`h-9 w-full rounded-md border bg-zinc-900/55 pl-7 pr-7 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75 ${
                                   isPriceLoading ? "border-zinc-600/40" : "border-zinc-800/25"
                               }`}
                           />
                          {isPriceLoading && (
                              <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-500/60" />
                          </span>
                          )}
                        </div>
                      </div>
                  )}
                  {isCash && (
                      <div>
                        <label className="mb-[6px] block text-[12px] text-zinc-500">Amount</label>
                        <div className="relative">
                          <span
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 select-none"
                            aria-hidden="true"
                          >
                            {getCurrencySymbol("USD")}
                          </span>
                          <input
                              type="number"
                              name="pricePerShare"
                              value={formData.pricePerShare}
                              onChange={handleInputChange}
                              placeholder="0.00"
                              step="any"
                              min="0"
                              className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 pl-7 pr-2.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                          />
                        </div>
                      </div>
                  )}
                </div>

                 {/* Quantity / Fees */}
                {isPurchaseOrSell && (
                    <div className="grid grid-cols-2 gap-[8px] mb-3">
                      <div>
                         <label className="mb-[6px] block text-[12px] text-zinc-500">Quantity</label>
                        <input
                            type="number"
                            name="quantity"
                            value={formData.quantity}
                            onChange={handleInputChange}
                            placeholder="0.00"
                            step="any"
                            min="0"
                            className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 px-2.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                        />
                      </div>
                       <div>
                         <label className="mb-[6px] block text-[12px] text-zinc-500">Fees</label>
                         <div className="relative">
                            <span
                              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 select-none"
                              aria-hidden="true"
                            >
                              {getCurrencySymbol("USD")}
                            </span>
                           <input
                               type="number"
                               name="fees"
                               value={formData.fees}
                               onChange={handleInputChange}
                               placeholder="0.00"
                               step="any"
                               min="0"
                               className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 pl-7 pr-2.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                           />
                         </div>
                       </div>
                    </div>
                )}

                {/* Cash amount display */}
                {isCash && (
                    <div className="mb-3">
                      <p className="text-[11px] text-zinc-500">
                        {formData.type === "deposit" ? "Deposit" : "Withdrawal"} amount:{" "}
                          <span className="font-mono text-[11px] text-zinc-300">
                          {formatAccountingMoney(parseFloat(formData.pricePerShare || "0"), {
                            decimals: 4,
                          })}
                        </span>
                      </p>
                    </div>
                )}

                {/* Dividend Details */}
                {isDividend && (
                    <div className="mb-3">
                      <div className="mb-2">
                        <label className="mb-1 block text-[12px] text-zinc-500">Dividend mode</label>
                        <div className="grid grid-cols-2 gap-[5px]">
                          {(["total", "perShare"] as const).map((mode) => (
                              <button
                                  key={mode}
                                  type="button"
                                  onClick={() => handleDividendModeChange(mode)}
                                  className={`h-8 rounded-md border text-[11px] transition-all duration-150 ${
                                      formData.dividendMode === mode
                                          ? "border-zinc-700/35 bg-zinc-800/35 text-zinc-200"
                                          : "border-zinc-800/20 bg-zinc-900/20 text-zinc-500 hover:bg-zinc-800/20 hover:text-zinc-300"
                                  }`}
                              >
                                {mode === "total" ? "Total cash" : "Per share"}
                              </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="mb-[6px] block text-[12px] text-zinc-500">
                          {formData.dividendMode === "total" ? "Total cash received" : "Per-share amount"}
                        </label>
                        <div className="relative">
                          <span
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 select-none"
                            aria-hidden="true"
                          >
                            {getCurrencySymbol(formData.currency ?? null)}
                          </span>
                          <input
                              type="number"
                              name="dividendAmount"
                              value={formData.dividendAmount}
                              onChange={handleInputChange}
                              placeholder="0.00"
                              step="any"
                              min="0"
                              className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 pl-7 pr-2.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                          />
                        </div>
                        {formData.dividendMode === "perShare" && currentShares > 0 && (
                            <p className="mt-1 text-[10px] text-zinc-600">
                              Computed total:{" "}
                              {formatTransactionMoney(
                                  parseFloat(formData.dividendAmount || "0") * currentShares,
                                  formData.currency ?? null,
                                  formData.unit ?? "Standard",
                              )}{" "}
                              ({currentShares} shares × per-share amount)
                            </p>
                        )}
                      </div>
                    </div>
                )}

                {/* Split Ratio */}
                {isSplit && (
                    <div className="mb-3">
                      <label className="mb-[6px] block text-[12px] text-zinc-500">Split ratio</label>
                      <input
                          type="number"
                          name="splitRatio"
                          value={formData.splitRatio}
                          onChange={handleInputChange}
                          placeholder="2"
                          step="any"
                          min="0"
                          className="h-9 w-full rounded-md border border-zinc-800/25 bg-zinc-900/55 px-2.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                      />
                      <p className="mt-1 text-[10px] text-zinc-600">
                        e.g. 2 for a 2-for-1 split, 3 for a 3-for-1 split
                      </p>
                    </div>
                )}

                {/* Notes */}
                <div className="mb-3">
                  <label className="mb-[6px] block text-[12px] text-zinc-500">Notes</label>
                  <textarea
                      name="notes"
                      value={formData.notes}
                      onChange={handleInputChange}
                      placeholder="Add a note..."
                      className="h-[120px] w-full resize-none rounded-md border border-zinc-800/25 bg-zinc-900/55 px-2.5 py-2 font-ui text-xs text-zinc-100 placeholder-zinc-600 outline-none transition-all duration-150 hover:border-zinc-700/35 focus:border-zinc-600/45 focus:bg-zinc-900/75"
                      rows={3}
                  />
                </div>
               </Scroll>

               <div className="h-px bg-zinc-800/30" />

              {/* Transaction footer — INSIDE the form */}
              <div className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-2">
                  {mode === "add" && (
                      <>
                        <button
                            type="button"
                            onClick={() => setMultipleMode((v) => !v)}
                            aria-pressed={multipleMode}
                            className="group flex items-center gap-2.5"
                        >
                          <span
                            className={`relative h-[17px] w-[29px] shrink-0 rounded-full border transition-all duration-200 ${
                              multipleMode
                                ? "border-[#ab8a5d]/45 bg-[#ab8a5d]/[0.12]"
                                : "border-white/[0.09] bg-zinc-900"
                            }`}
                          >
                            <span
                              className={`absolute left-[2px] top-[2px] h-[11px] w-[11px] rounded-full transition-all duration-200 ${
                                multipleMode
                                  ? "translate-x-[12px] bg-[#ab8a5d]"
                                  : "translate-x-0 bg-zinc-600"
                              }`}
                            />
                          </span>
                          <span
                            className={`text-[11px] transition-colors duration-200 ${
                              multipleMode ? "text-zinc-300" : "text-zinc-500"
                            }`}
                          >
                            Add multiple transactions
                          </span>
                        </button>
                        </>
                  )}
                </div>
                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-[34px] rounded-md border border-zinc-700/35 bg-zinc-800/45 px-5 font-ui text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700/50 disabled:opacity-50"
                >
                  {isSubmitting ? "..." : mode === "edit" ? "Save" : "Add"}
                </button>
               </div>
            </form>
          </div>

           {/* Lots workspace — independent column */}
           <div
               className="overflow-hidden transition-all duration-300 ease-out"
               style={{
                 width: multipleMode ? "450px" : "0px",
                 opacity: multipleMode ? 1 : 0,
               }}
           >
             <div className="flex h-full flex-col border-l border-zinc-800/30 p-3">
               <div className="rounded-lg border border-zinc-800/30 bg-zinc-900/35 flex h-full flex-col">
                 <div className="px-3 pt-3 pb-2">
                   <h3 className="font-ui text-[11px] font-medium tracking-[0.08em] text-zinc-500">
                     Multiple lots
                   </h3>
                 </div>
                 <div className="h-px bg-zinc-800/30" />

                 {lots.length === 0 ? (
                     <div className="flex flex-col items-center justify-center py-10 text-center">
                       <p className="text-[11px] text-zinc-500 mb-1">No lots created</p>
                       <p className="text-[10px] text-zinc-600">
                         Create multiple lots to view them as list
                       </p>
                     </div>
                 ) : (
                     <>
                       <div className="min-h-0 flex-1 overflow-y-auto hide-scrollbar px-3 py-2 space-y-1">
                         {lots.map((lot) => renderLotItem(lot))}
                       </div>
                       <div className="h-px bg-zinc-800/30" />
                       <div className="flex items-center justify-between px-3 py-2.5">
                         <button
                             type="button"
                             onClick={handleClearLots}
                             className="flex items-center gap-1.5 text-[11px] text-zinc-500 transition-colors hover:text-zinc-300"
                         >
                           <Trash2 className="h-3 w-3" />
                           <span>Clear all</span>
                         </button>
                         <button
                             type="button"
                             onClick={handleCreateAll}
                             disabled={isSubmitting}
                             className="h-[30px] rounded-md border border-zinc-700/35 bg-zinc-800/45 px-4 font-ui text-[11px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700/50 disabled:opacity-50"
                         >
                           {isSubmitting ? "..." : "Create"}
                         </button>
                       </div>
                     </>
                 )}
               </div>
             </div>
           </div>
        </div>
      </ZantheaModal>
  );
}
