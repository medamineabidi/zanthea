import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Plus,
  ArrowUp,
  ArrowDown,
  Minus,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import {
  searchAssets,
  getAssetDetails,
  candlesToChartPoints,
} from "@/lib/assetService";
import { getAssetIdentityKey, formatAssetIdentity } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageShell } from "@/components/shared/PageShell";
import { Divider } from "@/components/shared/Divider";
import {
  timeRanges,
  type TimeRange,
  type ChartPoint,
  type SearchableAsset,
} from "@/types";

const SAGE = "#8ca597";
const SAGE_TAB_BG = "rgba(140, 165, 151, 0.12)";
const TEXT_FAINT = "#565550";

const SERIES_COLORS = [
  "#d4d4d8",
  "#c98a4b",
  "#a78bd1",
  "#d9b26e",
  "#60a5fa",
  "#34d399",
  "#f472b6",
  "#fbbf24",
  "#f97316",
  "#8b5cf6",
  "#ec4899",
  "#14b8a3",
  "#f59e0b",
  "#6ee7b7",
  "#a78bfa",
  "#fc9873",
];

const DEFAULT_SUGGESTIONS = ["SPY", "QQQ", "BTC", "ETH", "GLD", "AAPL"];

interface ComparisonAsset extends SearchableAsset {
    identityKey: string;
    color: string;
}

let sessionSelectedAssets: ComparisonAsset[] | null = null;

const STORAGE_KEY = "zanthea.graphComparison.selectedAssets";

function isValidComparisonAsset(obj: unknown): obj is ComparisonAsset {
    if (typeof obj !== "object" || obj === null) return false;
    const a = obj as Record<string, unknown>;
    return (
        typeof a.identityKey === "string" &&
        typeof a.ticker === "string" &&
        typeof a.name === "string" &&
        typeof a.type === "string" &&
        typeof a.color === "string"
    );
}

function getStoredSelectedAssets(): ComparisonAsset[] {
    if (sessionSelectedAssets !== null) {
        return sessionSelectedAssets;
    }
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw) {
            sessionSelectedAssets = [];
            return [];
        }
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            sessionSelectedAssets = [];
            return [];
        }
        const valid = parsed.filter(isValidComparisonAsset);
        const deduped = valid.filter(
            (a, idx) => valid.findIndex((v) => v.identityKey === a.identityKey) === idx,
        );
        sessionSelectedAssets = deduped;
        return deduped;
    } catch {
        sessionSelectedAssets = [];
        return [];
    }
}

function persistSelectedAssets(assets: ComparisonAsset[]): void {
    sessionSelectedAssets = assets;
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
    } catch {
        // ignore storage errors
    }
}

/* ---------------------------------------------------------------------- */
/* Selected-asset row                                                      */
/* ---------------------------------------------------------------------- */
function AssetRow({
  s,
  isHidden,
  isRemoving,
  points,
  hasError,
  onToggle,
  onRemove,
}: {
  s: ComparisonAsset;
  isHidden: boolean;
  isRemoving: boolean;
  points: ChartPoint[] | undefined;
  hasError: boolean;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const first = points && points.length > 0 ? points[0].value : null;
  const last =
    points && points.length > 0 ? points[points.length - 1].value : null;
  const normalized =
    first != null && last != null && first !== 0
      ? ((last - first) / first) * 100
      : null;
  const positive = normalized != null && normalized >= 0;
  const flat = normalized != null && Math.abs(normalized) < 0.005;

  const Icon = flat ? Minus : positive ? ArrowUp : ArrowDown;
  const iconColor = flat
    ? "text-zinc-500"
    : positive
      ? "text-green-400"
      : "text-rose-400";

  return (
    <div
      onClick={onToggle}
      className={`asset-row fade-slide-in group relative flex items-center gap-2.5 rounded-lg px-2 py-2 cursor-pointer hover:bg-white/[0.03] ${isRemoving ? "removing" : ""}`}
      style={{
        opacity: isHidden ? 0.4 : 1,
        background: `linear-gradient(90deg, ${s.color}0A 0%, transparent 70%)`,
      }}
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: s.color, opacity: isHidden ? 0.3 : 1 }}
      />

      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-[13px] font-semibold ${isHidden ? "text-zinc-600" : "text-zinc-100"}`}
        >
          {s.ticker}
        </p>
        <p
          className={`truncate text-[10px] ${isHidden ? "text-zinc-700" : "text-zinc-500"}`}
        >
          {s.name}
        </p>
      </div>

      {hasError ? (
        <span className="shrink-0 text-[10px] text-rose-500/80 w-[54px] text-right">
          Error
        </span>
      ) : normalized != null ? (
        <div
          className={`shrink-0 flex items-center gap-1 w-[54px] justify-end ${iconColor} ${isHidden ? "opacity-60" : ""}`}
        >
          <Icon className="h-3 w-3" />
          <span className="text-[11.5px] font-semibold [font-variant-numeric:tabular-nums]">
            {positive && !flat ? "+" : ""}
            {normalized.toFixed(2)}%
          </span>
        </div>
      ) : (
        <span className="shrink-0 w-[54px]" />
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="shrink-0 opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-zinc-200 transition-all duration-150"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export default function GraphComparisonPage() {
   const [range, setRange] = useState<TimeRange>("1Y");
   const [series, setSeries] = useState<ComparisonAsset[]>(() =>
       getStoredSelectedAssets()
   );
  const [histories, setHistories] = useState<Map<string, ChartPoint[]>>(
    new Map(),
  );
  const [historyErrors, setHistoryErrors] = useState<Map<string, string>>(
    new Map(),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchableAsset[]>([]);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [hiddenSet, setHiddenSet] = useState<Set<string>>(new Set());
  const [removingSet, setRemovingSet] = useState<Set<string>>(new Set());
  const [retryVersion, setRetryVersion] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const colorCounterRef = useRef(0);
  const fetchedRef = useRef<Set<string>>(new Set());
  const rangeRef = useRef(range);
  rangeRef.current = range;

  useEffect(() => {
    fetchedRef.current = new Set();
  }, [range]);

  useEffect(() => {
    const currentIdentities = series.map((s) => s.identityKey);
    const needed = currentIdentities.filter(
      (id) => !fetchedRef.current.has(id),
    );
    if (needed.length === 0) return;

    let cancelled = false;

    Promise.all(
      needed.map(async (identityKey) => {
        const asset = series.find((s) => s.identityKey === identityKey);
        if (!asset) return;
        try {
          const details = await getAssetDetails(
            asset.ticker,
            asset.id ?? null,
            rangeRef.current,
            asset.provider || "",
            asset.providerId || "",
            asset.type,
            asset.name,
          );
          if (cancelled) return;
          if (!details) {
            throw new Error("Asset details returned null");
          }
          const points = candlesToChartPoints(details.candles);
          setHistories((prev) => {
            const next = new Map(prev);
            next.set(identityKey, points);
            return next;
          });
          fetchedRef.current.add(identityKey);
        } catch (err) {
          if (cancelled) return;
          const message =
            err instanceof Error ? err.message : "Failed to load history";
          setHistoryErrors((prev) => {
            const next = new Map(prev);
            next.set(identityKey, message);
            return next;
          });
          fetchedRef.current.add(identityKey);
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [series, range, retryVersion]);

  const submitSearch = useCallback(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length === 0 || isSearchLoading) return;

    const currentRequestId = ++requestIdRef.current;
    setIsSearchLoading(true);
    setHasSearched(true);
    setSearchResults([]);

    searchAssets(trimmed)
      .then((data) => {
        if (currentRequestId !== requestIdRef.current) return;
        setSearchResults(data);
      })
      .catch(() => {
        if (currentRequestId !== requestIdRef.current) return;
        setSearchResults([]);
      })
      .finally(() => {
        if (currentRequestId === requestIdRef.current) {
          setIsSearchLoading(false);
        }
      });
  }, [searchQuery, isSearchLoading]);

   const addSeries = useCallback((asset: SearchableAsset) => {
       const identityKey = getAssetIdentityKey(asset);
       setSeries((prev) => {
           if (prev.some((s) => s.identityKey === identityKey)) return prev;
           const usedColors = new Set(prev.map((s) => s.color));
           const color =
               SERIES_COLORS.find((c) => !usedColors.has(c)) ??
               SERIES_COLORS[colorCounterRef.current % SERIES_COLORS.length];
           colorCounterRef.current += 1;
            const next = [...prev, { ...asset, identityKey, color }];
            persistSelectedAssets(next);
            return next;
        });
       setSearchQuery("");
       setSearchResults([]);
       setHasSearched(false);
       setIsSearchLoading(false);
   }, []);

   const removeSeries = useCallback((identityKey: string) => {
       setRemovingSet((prev) => new Set(prev).add(identityKey));
       setTimeout(() => {
            setSeries((prev) => {
                const next = prev.filter((s) => s.identityKey !== identityKey);
                persistSelectedAssets(next);
                return next;
            });
           setRemovingSet((prev) => {
        const next = new Set(prev);
        next.delete(identityKey);
        return next;
      });
      setHiddenSet((prev) => {
        const next = new Set(prev);
        next.delete(identityKey);
        return next;
      });
      setHistories((prev) => {
        const next = new Map(prev);
        next.delete(identityKey);
        return next;
      });
      setHistoryErrors((prev) => {
        const next = new Map(prev);
        next.delete(identityKey);
        return next;
      });
    }, 220);
  }, []);

  const toggleHidden = useCallback((identityKey: string) => {
    setHiddenSet((prev) => {
      const next = new Set(prev);
      if (next.has(identityKey)) next.delete(identityKey);
      else next.add(identityKey);
      return next;
    });
  }, []);

   const clearAll = useCallback(() => {
       setSeries([]);
       persistSelectedAssets([]);
       setHiddenSet(new Set());
       setHistories(new Map());
       setHistoryErrors(new Map());
       fetchedRef.current = new Set();
       colorCounterRef.current = 0;
   }, []);

   const retryErrors = useCallback(() => {
       const erroredKeys = Array.from(historyErrors.keys());
       if (erroredKeys.length === 0) return;
       setHistoryErrors(new Map());
       erroredKeys.forEach((key) => fetchedRef.current.delete(key));
       setRetryVersion((v) => v + 1);
   }, [historyErrors]);

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenSet.has(s.identityKey)),
    [series, hiddenSet],
  );

  const chartData = useMemo(() => {
    if (visibleSeries.length === 0) return [];
    const allDates = new Set<string>();
    const seriesData = new Map<string, Map<string, number>>();
    visibleSeries.forEach((s) => {
      const points = histories.get(s.identityKey) || [];
      const lookup = new Map<string, number>();
      points.forEach((p) => {
        if (Number.isFinite(p.value) && p.value !== 0) {
          lookup.set(p.date, p.value);
        }
        allDates.add(p.date);
      });
      seriesData.set(s.identityKey, lookup);
    });
    const sortedDates = Array.from(allDates).sort();
    const result = sortedDates.map((date) => {
      const row: Record<string, string | number | null> = { date };
      visibleSeries.forEach((s) => {
        const value = seriesData.get(s.identityKey)?.get(date);
        row[s.identityKey] = value ?? null;
      });
      return row;
    });
    return result;
  }, [visibleSeries, histories]);

  const baselines = useMemo(() => {
    const map = new Map<string, number>();
    visibleSeries.forEach((s) => {
      const baseline = chartData.find((row) => {
        const value = row[s.identityKey];
        return (
          typeof value === "number" && Number.isFinite(value) && value !== 0
        );
      })?.[s.identityKey] as number | undefined;
      if (
        typeof baseline === "number" &&
        Number.isFinite(baseline) &&
        baseline !== 0
      ) {
        map.set(s.identityKey, baseline);
      }
    });
    return map;
  }, [chartData, visibleSeries]);

  const normalizedChartData = useMemo(() => {
    if (chartData.length === 0) return [];
    const result = chartData.map((row) => {
      const newRow: Record<string, string | number | null> = { date: row.date };
      visibleSeries.forEach((s) => {
        const raw = row[s.identityKey];
        const baseline = baselines.get(s.identityKey);
        if (
          typeof raw === "number" &&
          Number.isFinite(raw) &&
          raw !== 0 &&
          baseline != null &&
          Number.isFinite(baseline) &&
          baseline !== 0
        ) {
          newRow[s.identityKey] = ((raw - baseline) / baseline) * 100;
        } else {
          newRow[s.identityKey] = null;
        }
      });
      return newRow;
    });
    return result;
  }, [chartData, visibleSeries, baselines]);

  const domain = useMemo(() => {
    if (normalizedChartData.length === 0 || visibleSeries.length === 0)
      return [-5, 5];
    const values: number[] = [];
    visibleSeries.forEach((s) => {
      normalizedChartData.forEach((row) => {
        const v = row[s.identityKey];
        if (typeof v === "number" && Number.isFinite(v)) {
          values.push(v);
        }
      });
    });
    if (values.length === 0) return [-5, 5];
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 0);
    const pad = Math.max((max - min) * 0.08, 1);
    return [Math.floor(min - pad), Math.ceil(max + pad)];
  }, [normalizedChartData, visibleSeries]);

  const firstChartDate = chartData[0]?.date;
  const lastChartDate = chartData[chartData.length - 1]?.date;

  const dateRangeLabel = useMemo(() => {
    if (!firstChartDate || !lastChartDate) return "Select assets to compare";
    const fmt = (dateStr: string) =>
      new Date(`${dateStr}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    return `${fmt(firstChartDate as string)} → ${fmt(lastChartDate as string)}`;
  }, [firstChartDate, lastChartDate]);

  const handleSuggestionClick = useCallback(
    async (ticker: string) => {
      try {
        const results = await searchAssets(ticker);
        const upper = ticker.toUpperCase();
        const match =
          results.find((a) => a.ticker.toUpperCase() === upper) ?? results[0];
        if (match) {
          addSeries(match);
        }
      } catch {
        // ignore
      }
    },
       [addSeries],
   );

   const isSearching = searchQuery.trim().length > 0;
  const showResultsPanel = isSearching && hasSearched;

  const availableSuggestions = DEFAULT_SUGGESTIONS.filter(
    (ticker) =>
      !series.some((s) => s.ticker.toUpperCase() === ticker.toUpperCase()),
  );

  return (
    <PageShell
      header={
        <PageHeader
          title="Graph Comparison"
          subtitle="Compare asset performance"
          bottom={<Divider />}
        />
      }
    >
      <div className="min-h-0 flex-1 flex flex-col w-11/12 mx-auto px-5 sm:px-7 pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-stretch min-h-0 flex-1">
            {/* Sidebar */}
            <div className="min-h-0 flex-1 flex flex-col rounded-xl border border-zinc-800/40 bg-zinc-900/20 p-4 flex flex-col min-h-0 overflow-hidden transition-colors duration-200 hover:bg-zinc-900/30">
              <div className="relative mb-3 shrink-0">
                <Plus className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  ref={inputRef}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (hasSearched) setHasSearched(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      submitSearch();
                    }
                  }}
                  placeholder="Compare graphs"
                  className="w-full rounded-lg border border-white/[0.05] bg-zinc-900/40 py-2 pl-8 pr-16 text-[12.5px] text-zinc-300 placeholder:text-zinc-600 outline-none transition-colors focus:border-[rgba(140,165,151,0.4)]"
                />
                {searchQuery.trim().length > 0 && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                      setHasSearched(false);
                      setIsSearchLoading(false);
                    }}
                    className="absolute right-8 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-zinc-500 transition-all duration-150 hover:text-zinc-300 hover:bg-white/[0.06]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
                <button
                  onClick={submitSearch}
                  disabled={searchQuery.trim().length === 0 || isSearchLoading}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition-all duration-150 hover:text-zinc-300 hover:bg-white/[0.06] disabled:opacity-40"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <span
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/[0.08] px-1.5 py-0.5 text-[10px] text-zinc-600 pointer-events-none opacity-0"
                  aria-hidden="true"
                >
                  C
                </span>
              </div>

              {/* Persistent suggestion pills — always visible, wrap, minimal footprint */}
              {availableSuggestions.length > 0 && (
                <div className="mb-3 shrink-0">
                  <div className="flex flex-wrap gap-1.5">
                    <AnimatePresence mode="popLayout">
                      {availableSuggestions.map((ticker) => (
                        <motion.button
                          key={ticker}
                          layout
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 32,
                          }}
                          onClick={() => handleSuggestionClick(ticker)}
                          className="rounded-full border border-white/[0.06] bg-white/[0.02] px-2.5 py-1 text-[10.5px] font-medium text-zinc-400 transition-all duration-150 hover:border-[rgba(140,165,151,0.4)] hover:text-zinc-100 hover:-translate-y-px"
                        >
                          + {ticker}
                        </motion.button>
                      ))}
                </AnimatePresence>
              </div>
            </div>
              )}

              <div className="h-px bg-zinc-800/40 mb-3 shrink-0" />

              {series.length > 0 && (
                <div className="mb-3 shrink-0 flex justify-end">
                  <button
                    onClick={clearAll}
                    className="text-[10.5px] font-medium text-zinc-500 transition-colors duration-150 hover:text-rose-400"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Stretchy area: search results OR selected asset rows — takes all remaining height */}
               <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden hide-scrollbar pr-0.5">
                <AnimatePresence mode="wait">
                  {showResultsPanel ? (
                    <motion.div
                      key="results"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      <p className="px-1 mb-1.5 text-[10px] uppercase tracking-[0.08em] text-zinc-600">
                        {isSearchLoading
                          ? "Searching…"
                          : `${searchResults.length} result${searchResults.length === 1 ? "" : "s"}`}
                      </p>
                      {isSearchLoading ? (
                        <div className="flex flex-col items-center justify-center py-10 text-zinc-600">
                          <p className="text-xs">Searching...</p>
                        </div>
                      ) : searchResults.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 text-zinc-600">
                          <p className="text-xs">No assets found</p>
                          <p className="text-[10px] text-zinc-700 mt-1">
                            Try a different search term
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          {searchResults.map((asset, idx) => {
                            const identityKey = getAssetIdentityKey(asset);
                            const isDuplicate = series.some(
                              (s) => s.identityKey === identityKey,
                            );
                            const identity = formatAssetIdentity({
                              ticker: asset.ticker,
                              name: asset.name,
                              asset_type: asset.type,
                              type: asset.type,
                              exchange: asset.exchange,
                            });
                            return (
                              <motion.button
                                key={identityKey}
                                initial={{ opacity: 0, x: -6 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{
                                  duration: 0.2,
                                  delay: Math.min(idx * 0.02, 0.4),
                                }}
                                onClick={() => !isDuplicate && addSeries(asset)}
                                disabled={isDuplicate}
                                className={`w-full text-left rounded-lg px-2.5 py-2 transition-all duration-150 ${isDuplicate ? "opacity-30 cursor-default" : "hover:bg-white/[0.03]"}`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[12.5px] font-medium text-zinc-200">
                                      {identity.primary}
                                    </div>
                                    <div className="truncate text-[10px] text-zinc-500">
                                      {identity.secondary} ·{" "}
                                      {identity.assetType}
                                    </div>
                                  </div>
                                  {!isDuplicate && (
                                    <span className="text-[10px] text-zinc-600 ml-2 shrink-0">
                                      Add
                                    </span>
                                  )}
                                </div>
                              </motion.button>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="selected"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      {series.length === 0 ? (
                        <p className="px-1 py-6 text-center text-xs text-zinc-600">
                          Add assets above to start comparing.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {series.map((s) => (
                            <AssetRow
                              key={s.identityKey}
                              s={s}
                              isHidden={hiddenSet.has(s.identityKey)}
                              isRemoving={removingSet.has(s.identityKey)}
                              points={histories.get(s.identityKey)}
                              hasError={historyErrors.has(s.identityKey)}
                              onToggle={() => toggleHidden(s.identityKey)}
                              onRemove={() => removeSeries(s.identityKey)}
                            />
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
                </div>
             </div>

             {/* Chart section */}
            <div className="min-h-0 flex-1 flex flex-col min-w-0 rounded-xl border border-zinc-800/40 bg-zinc-900/20 p-6 flex flex-col overflow-hidden transition-colors duration-200 hover:bg-zinc-900/30">
              {/* Chart controls — INSIDE chart section */}
              <div className="mb-4 flex items-center justify-end gap-2">
                <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5">
                  {timeRanges.map((r) => {
                    const isActive = r === range;
                    return (
                      <button
                        key={r}
                        onClick={() => setRange(r)}
                        className="px-2.5 py-1 text-[11.5px] font-medium rounded-md transition-all duration-150"
                        style={{
                          color: isActive ? SAGE : TEXT_FAINT,
                          backgroundColor: isActive
                            ? SAGE_TAB_BG
                            : "transparent",
                        }}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              {series.length === 0 || visibleSeries.length === 0 ? (
                <div className="flex min-h-0 flex-1 items-center justify-center text-center">
                  <div>
                    <p className="text-sm text-zinc-500">
                      Add assets to compare their relative performance.
                    </p>
                    <p className="mt-1 text-xs text-zinc-600">
                      Search for assets or use suggestions to build a comparison
                      chart.
                    </p>
                  </div>
                </div>
              ) : normalizedChartData.length === 0 &&
                visibleSeries.some((s) => historyErrors.has(s.identityKey)) ? (
                <div className="flex min-h-0 flex-1 items-center justify-center text-center">
                  <div>
                    <p className="text-sm text-rose-500/80">
                      Unable to load comparison data
                    </p>
                    <button
                      onClick={retryErrors}
                      className="mt-3 px-3 py-1.5 text-[11.5px] font-medium text-zinc-300 rounded-md border border-zinc-700 transition-colors duration-150 hover:bg-white/[0.04] hover:border-zinc-600"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative min-h-0 flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={normalizedChartData}
                      margin={{ top: 10, right: 78, left: 0, bottom: 10 }}
                    >
                      <CartesianGrid
                        stroke="#27272a"
                        strokeDasharray="2 6"
                        vertical={false}
                      />
                      <YAxis domain={domain} hide />
                      <XAxis dataKey="date" hide />
                      <ReferenceLine
                        y={0}
                        stroke="#3f3f46"
                        strokeDasharray="3 3"
                      />
                      <Tooltip
                        content={
                          <CustomTooltip visibleSeries={visibleSeries} />
                        }
                        cursor={{
                          stroke: "rgba(255,255,255,0.15)",
                          strokeWidth: 1,
                        }}
                      />
                      {visibleSeries.map((s) => (
                        <Line
                          key={s.identityKey}
                          type="monotone"
                          dataKey={s.identityKey}
                          stroke={s.color}
                          strokeWidth={1.75}
                          dot={false}
                          activeDot={{ r: 3.5, strokeWidth: 0 }}
                          isAnimationActive
                          animationDuration={600}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>

                  <div className="pointer-events-none absolute inset-y-0 right-0 w-[78px]">
                    {visibleSeries.map((s) => {
                      const baseline = baselines.get(s.identityKey);
                      const lastValue = [...chartData].reverse().find((row) => {
                        const v = row[s.identityKey];
                        return typeof v === "number" && Number.isFinite(v);
                      })?.[s.identityKey];
                      if (
                        baseline == null ||
                        baseline === 0 ||
                        lastValue == null
                      )
                        return null;
                      const lastNum = Number(lastValue);
                      if (!Number.isFinite(lastNum)) return null;
                      const normalized =
                        ((lastNum - baseline) / baseline) * 100;
                      const [min, max] = domain;
                      const topPct = Math.min(
                        96,
                        Math.max(2, ((max - normalized) / (max - min)) * 100),
                      );
                      const positive = normalized >= 0;
                      return (
                        <div
                          key={s.identityKey}
                          className="absolute left-1 -translate-y-1/2 whitespace-nowrap text-[11px] font-semibold [font-variant-numeric:tabular-nums]"
                          style={{ top: `${topPct}%`, color: s.color }}
                        >
                          {positive ? "+" : ""}
                          {normalized.toFixed(2)}%
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

               <div className="mt-4 shrink-0 flex items-center justify-between border-t border-zinc-800/40 pt-4">
                 <p className="text-xs text-zinc-500">{dateRangeLabel}</p>
                 <div className="flex items-center gap-3 flex-wrap justify-end">
                   {series.map((s) => (
                     <div
                       key={s.identityKey}
                       className="flex items-center gap-1.5"
                     >
                       <span
                         className="h-1.5 w-1.5 rounded-full"
                         style={{
                           backgroundColor: s.color,
                           opacity: hiddenSet.has(s.identityKey) ? 0.25 : 1,
                         }}
                       />
                       <span
                         className={`text-[11px] ${hiddenSet.has(s.identityKey) ? "text-zinc-700" : "text-zinc-400"}`}
                       >
                         {s.ticker}
                       </span>
                     </div>
                   ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </PageShell>
  );
}

function CustomTooltip({
  active,
  payload,
  label,
  visibleSeries,
}: {
  active?: boolean;
  payload?: any[];
  label?: string;
  visibleSeries: ComparisonAsset[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/[0.06] bg-zinc-950/90 backdrop-blur-md px-3 py-2.5 shadow-xl min-w-[168px]">
      <p className="text-xs text-zinc-500 mb-1.5">
        {label
          ? new Date(`${label}T00:00:00Z`).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : ""}
      </p>
      <div className="flex flex-col gap-1">
        {visibleSeries.map((s) => {
          const rawValue = payload.find(
            (p) => p.dataKey === s.identityKey,
          )?.value;
          if (rawValue == null) return null;
          const normalized = Number(rawValue);
          if (!Number.isFinite(normalized)) return null;
          const positive = normalized >= 0;
          return (
            <div
              key={s.identityKey}
              className="flex items-center justify-between gap-6"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[11px] text-zinc-400">{s.ticker}</span>
              </div>
              <span
                className="text-[11.5px] font-semibold [font-variant-numeric:tabular-nums]"
                style={{ color: positive ? SAGE : "#dd6b62" }}
              >
                {positive ? "+" : ""}
                {normalized.toFixed(2)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
