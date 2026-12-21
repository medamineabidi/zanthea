import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { Divider } from "@/components/shared/Divider";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageShell } from "@/components/shared/PageShell";
import { CenteredState } from "@/components/shared/CenteredState";
import { fetchPortfolioHistory, fetchPortfolioReturn, getPositions } from "@/lib/positionService";
import { setCashFlowCompleteness } from "@/api/portfolios";
import { normalizeError } from "@/lib/appError";
import { formatAccountingMoney, formatPercent } from "@/lib/format";
import {
  type PortfolioHistoryPoint,
  type PortfolioHistoryResponse,
  type PortfolioReturnResponse,
  type Position,
} from "@/types";
import {
  Bar,
  BarChart,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

const GOLD = "#D4AF37";
const POSITIVE = "#10B981";
const NEGATIVE = "#EF4444";
const TEXT = "#e4e4e7";
const TEXT_FAINT = "#5A5A62";
const DIVIDER = "#27272A";

const GRANULARITY_OPTIONS = ["Day", "Week", "Month", "Year"] as const;
type Granularity = (typeof GRANULARITY_OPTIONS)[number];

const RANGE_OPTIONS = ["1M", "3M", "6M", "1Y", "2Y", "5Y", "YTD"] as const;
type RangeOption = (typeof RANGE_OPTIONS)[number];

const MAX_BARS_FOR_GRANULARITY: Record<Granularity, number> = {
  Day: 90,
  Week: 60,
  Month: 36,
  Year: 12,
} as const;

export function estimateDays(range: RangeOption): number {
  switch (range) {
    case "1M":
      return 30;
    case "3M":
      return 90;
    case "6M":
      return 180;
    case "1Y":
      return 365;
    case "2Y":
      return 730;
    case "5Y":
      return 1825;
    case "YTD":
      return new Date().getMonth() + 1;
    default:
      return 0;
  }
}

export function getAllowedGranularities(range: RangeOption): Granularity[] {
  const days = estimateDays(range);
  const result: Granularity[] = [...GRANULARITY_OPTIONS];

  if (days / 1 > MAX_BARS_FOR_GRANULARITY.Day) {
    const idx = result.indexOf("Day");
    if (idx !== -1) result.splice(idx, 1);
  }
  if (days / 7 > MAX_BARS_FOR_GRANULARITY.Week) {
    const idx = result.indexOf("Week");
    if (idx !== -1) result.splice(idx, 1);
  }
  if (days / 30 > MAX_BARS_FOR_GRANULARITY.Month) {
    const idx = result.indexOf("Month");
    if (idx !== -1) result.splice(idx, 1);
  }

  return result;
}

export function getNearestGranularity(
  granularity: Granularity,
  allowed: Granularity[],
): Granularity {
  if (allowed.includes(granularity)) return granularity;
  const order = [...GRANULARITY_OPTIONS];
  let best = allowed[0];
  let bestDist = Infinity;
  for (const g of allowed) {
    const dist = Math.abs(order.indexOf(g) - order.indexOf(granularity));
    if (dist < bestDist) {
      bestDist = dist;
      best = g;
    }
  }
  return best;
}

interface PerformancePageProps {
  canonicalPortfolioId: number | null;
  refreshHistoryKey?: number;
}

interface PeriodPnL {
  key: string;
  label: string;
  date: string;
  pnl: number;
  percent: number;
  value: number;
  startValue: number;
}

function getGroupKey(dateStr: string, granularity: Granularity): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    return "invalid";
  }
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const week = getIsoWeek(d);

  switch (granularity) {
    case "Day":
      return `${y}-${m}-${day}`;
    case "Week":
      return `${y}-W${week}`;
    case "Month":
      return `${y}-${m}`;
    case "Year":
      return `${y}`;
  }
}

function getIsoWeek(date: Date): number {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function formatDateLabel(dateStr: string, granularity: Granularity): string {
  const d = new Date(`${dateStr}T00:00:00Z`);

  switch (granularity) {
    case "Day": {
      const month = d.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      });
      const day = d.getUTCDate();
      return `${month} ${day}`;
    }
    case "Week": {
      const week = getIsoWeek(d);
      return `W${week} '${String(d.getUTCFullYear()).slice(2)}`;
    }
    case "Month":
      return `${d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} '${String(d.getUTCFullYear()).slice(2)}`;
    case "Year":
      return d.getUTCFullYear().toString();
  }
}

function computePeriodPnL(
  points: PortfolioHistoryPoint[],
  granularity: Granularity,
): PeriodPnL[] {
  if (points.length === 0) return [];

  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const groups = new Map<string, PortfolioHistoryPoint[]>();

  for (const point of sorted) {
    const key = getGroupKey(point.date, granularity);
    const existing = groups.get(key);
    if (existing) {
      existing.push(point);
    } else {
      groups.set(key, [point]);
    }
  }

  const result: PeriodPnL[] = [];

  groups.forEach((groupPoints, key) => {
    const start = groupPoints[0];
    const end = groupPoints[groupPoints.length - 1];
    const startValue = start.total_portfolio_value;
    const endValue = end.total_portfolio_value;

    let pnl: number;
    let percent: number;

    if (granularity === "Day") {
      pnl = end.value_change ?? endValue - startValue;
      percent =
        end.value_change_percent ??
        (startValue !== 0 ? ((endValue - startValue) / startValue) * 100 : 0);
    } else {
      pnl = endValue - startValue;
      percent =
        startValue !== 0 ? ((endValue - startValue) / startValue) * 100 : 0;
    }

    result.push({
      key,
      label: formatDateLabel(end.date, granularity),
      date: end.date,
      pnl,
      percent,
      value: endValue,
      startValue,
    });
  });

  result.sort((a, b) => a.date.localeCompare(b.date));
  return result;
}

function reduceForAxis(data: PeriodPnL[]): { min: number; max: number } {
  if (data.length === 0) return { min: -5, max: 5 };
  const values = data.map((d) => d.percent);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const min = Math.min(rawMin, -1);
  const max = Math.max(rawMax, 1);
  const range = max - min;
  const pad = Math.max(range * 0.15, 0.5);
  return { min: Math.floor(min - pad), max: Math.ceil(max + pad) };
}

function generateTicks(domain: { min: number; max: number }): number[] {
  const { min, max } = domain;
  const range = max - min;
  const step = range <= 5 ? 1 : range <= 10 ? 2 : range <= 20 ? 5 : 10;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) {
    ticks.push(v);
  }
  return ticks;
}

function getBarColor(pnl: number): string {
  const base = pnl > 0 ? POSITIVE : pnl < 0 ? NEGATIVE : TEXT_FAINT;
  return base;
}

function PerformanceTooltip({ active, payload, label }: any) {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0].payload as PeriodPnL;
  const color = data.pnl > 0 ? POSITIVE : data.pnl < 0 ? NEGATIVE : TEXT_FAINT;

  return (
    <div className="rounded-md border border-zinc-800/60 bg-[#0b0d0c]/95 px-3 py-2.5 shadow-xl text-xs">
      <p className="font-medium text-zinc-400 mb-1.5">{label}</p>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-20">
          <span className="text-zinc-500">P&amp;L</span>
          <span
            className="font-mono font-semibold [font-variant-numeric:tabular-nums]"
            style={{ color }}
          >
            {formatAccountingMoney(data.pnl, { sign: "always" })}
          </span>
        </div>
        <div className="flex items-center justify-between gap-20">
          <span className="text-zinc-500">Return</span>
          <span
            className="font-mono font-semibold [font-variant-numeric:tabular-nums]"
            style={{ color }}
          >
            {formatPercent(data.percent, { sign: "always", decimals: 2 })}
          </span>
        </div>
        <div className="flex items-center justify-between gap-20">
          <span className="text-zinc-400">Portfolio value</span>
          <span className="font-mono font-semibold text-zinc-100 [font-variant-numeric:tabular-nums]">
            {formatAccountingMoney(data.value)}
          </span>
        </div>
      </div>
    </div>
  );
}

function PillTabs({
  options,
  value,
  onChange,
  disabledOptions,
}: {
  options: readonly string[];
  value: string;
  onChange: (val: string) => void;
  disabledOptions?: readonly string[];
}) {
  const disabledSet = disabledOptions ? new Set(disabledOptions) : null;
  return (
    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04]">
      {options.map((opt) => {
        const active = opt === value;
        const disabled = disabledSet ? disabledSet.has(opt) : false;
        return (
          <button
            key={opt}
            onClick={() => onChange(opt)}
            disabled={disabled}
            className="px-2.5 py-1 text-[11.5px] font-medium rounded-md transition-all duration-150"
            style={{
              color: active
                ? "#8ca597"
                : disabled
                  ? "#565550"
                  : "#565550",
              backgroundColor: active
                ? "rgba(140, 165, 151, 0.12)"
                : "transparent",
              opacity: disabled && !active ? 0.45 : 1,
              cursor: disabled ? "default" : "pointer",
            }}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}


export function PerformancePage({
  canonicalPortfolioId,
  refreshHistoryKey = 0,
}: PerformancePageProps) {
  const [granularity, setGranularity] = useState<Granularity>("Week");
  const [range, setRange] = useState<RangeOption>("3M");
  const [history, setHistory] = useState<PortfolioHistoryResponse | null>(null);
  const [returnData, setReturnData] = useState<PortfolioReturnResponse | null>(null);
  useEffect(() => {
    if (returnData) {
      setCompleteFrom(returnData.period_start);
      setCompleteThrough(returnData.period_end);
    }
  }, [returnData]);
  const [completenessUpdating, setCompletenessUpdating] = useState(false);
  const [completenessError, setCompletenessError] = useState<string | null>(null);
  const [completenessTick, setCompletenessTick] = useState(0);
  const [completeFrom, setCompleteFrom] = useState("");
  const [completeThrough, setCompleteThrough] = useState("");
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    if (canonicalPortfolioId === null) {
      setHistory(null);
      setReturnData(null);
      setPositions([]);
      setError(null);
      setLoading(false);
      setCompleteFrom("");
      setCompleteThrough("");
      setCompletenessError(null);
      setCompletenessUpdating(false);
      return;
    }

    const currentFetchId = ++fetchIdRef.current;
    const controller = new AbortController();
    let cancelled = false;

    const isInitialLoad = currentFetchId === 1;
    setLoading(true);
    setError(null);
    setHistory(null);
    setReturnData(null);
    setPositions([]);
    setCompleteFrom("");
    setCompleteThrough("");
    setCompletenessError(null);

    let historyPromise: Promise<PortfolioHistoryResponse>;
    let returnPromise: Promise<PortfolioReturnResponse>;
    let positionsPromise: Promise<Position[]>;

    try {
      historyPromise = fetchPortfolioHistory(canonicalPortfolioId, range);
      returnPromise = fetchPortfolioReturn(canonicalPortfolioId, range);
      positionsPromise = getPositions(canonicalPortfolioId);
    } catch (err) {
      if (!cancelled) {
        console.error("[PERFORMANCE] fetch failed:", err);
        const norm = normalizeError(err, { operation: "portfolio performance" });
        setError(norm.userMessage);
        setLoading(false);
      }
      return;
    }

    Promise.all([historyPromise, returnPromise, positionsPromise])
      .then(([historyResponse, returnResponse, positionsResponse]) => {
        if (cancelled || currentFetchId !== fetchIdRef.current) return;
        setHistory(historyResponse);
        setReturnData(returnResponse);
        setPositions(positionsResponse);
        setLoading(false);
        setError(null);
      })
      .catch((err) => {
        if (cancelled || currentFetchId !== fetchIdRef.current) return;
        console.error("[PERFORMANCE] fetchPortfolioHistory failed:", err);
        const norm = normalizeError(err, { operation: "portfolio performance" });

        setLoading(false);
        if (isInitialLoad) {
          setError(norm.userMessage);
          setHistory(null);
          setReturnData(null);
          setPositions([]);
         } else {
           setError(norm.userMessage);
         }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canonicalPortfolioId, range, refreshHistoryKey, completenessTick]);

  const allowedGranularities = useMemo(
    () => getAllowedGranularities(range),
    [range],
  );

  useEffect(() => {
    if (!allowedGranularities.includes(granularity)) {
      const nearest = getNearestGranularity(granularity, allowedGranularities);
      if (nearest !== granularity) {
        setGranularity(nearest as Granularity);
      }
    }
  }, [range, granularity, allowedGranularities]);

  const handleRangeChange = (nextRange: RangeOption) => {
    setRange(nextRange);
    const nextAllowed = getAllowedGranularities(nextRange);
    if (!nextAllowed.includes(granularity)) {
      setGranularity(getNearestGranularity(granularity, nextAllowed) as Granularity);
    }
  };

  const handleGranularityChange = (nextGranularity: Granularity) => {
    if (!allowedGranularities.includes(nextGranularity)) return;
    setGranularity(nextGranularity);
  };

  const periodPnL = useMemo(() => {
    if (!history) return [];
    return computePeriodPnL(history.points, granularity);
  }, [history, granularity]);

  const axisDomain = useMemo(() => reduceForAxis(periodPnL), [periodPnL]);

  const summary = useMemo(() => {
    if (periodPnL.length === 0) return null;

    const first = periodPnL[0];
    const last = periodPnL[periodPnL.length - 1];
    const startValue = first.startValue;
    const endValue = last.value;

    // Total Return comes from the backend's Modified Dietz calculation.
    // The backend is authoritative for performance availability; never
    // fabricate a percentage from frontend arithmetic.
    let portfolioReturn: number | null;
    if (returnData && returnData.return_pct != null) {
      portfolioReturn = returnData.return_pct * 100;
    } else {
      portfolioReturn = null;
    }

    // Total P&L: the portfolio value already reflects all external cash
    // flows (deposits fund purchases that are valued in portfolio_value),
    // so the net P&L is simply the change in portfolio value.
    const totalPnL = endValue - startValue;

    const bestPeriod = periodPnL.reduce((best, p) =>
      p.percent > best.percent ? p : best,
    );
    const worstPeriod = periodPnL.reduce((worst, p) =>
      p.percent < worst.percent ? p : worst,
    );
    const winRate =
      (periodPnL.filter((p) => p.percent > 0).length / periodPnL.length) * 100;

    let startDate = first.label;
    if (first.date) {
      const d = new Date(`${first.date}T00:00:00Z`);
      startDate = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    }
    let endDate = last.label;
    if (last.date) {
      const d = new Date(`${last.date}T00:00:00Z`);
      endDate = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    }

    return {
      totalPnL,
      portfolioReturn,
      lifetimePnl: returnData ? returnData.lifetime_pnl : null,
      bestPeriod,
      worstPeriod,
      winRate,
      endValue,
      startDate,
      endDate,
      periodsCount: periodPnL.length,
    };
  }, [periodPnL, returnData]);

  const heroColor =
    summary && summary.portfolioReturn != null && summary.portfolioReturn > 0
      ? POSITIVE
      : summary && summary.portfolioReturn != null && summary.portfolioReturn < 0
        ? NEGATIVE
        : TEXT;

  const formatXAxisTick = useCallback(
    (tick: string, index: number) => {
      if (!tick) return "";
      const total = periodPnL.length;
      const modMap: Record<Granularity, number> = {
        Day: 3,
        Week: 2,
        Month: 2,
        Year: 1,
      };
      const mod = modMap[granularity] ?? 1;

      if (total <= 12) return tick;
      if (index % mod !== 0) return "";
      return tick;
    },
    [periodPnL, granularity],
  );

  const isGenuinelyEmpty = useMemo(() => {
    if (canonicalPortfolioId === null || loading || error) return false;
    return positions.length === 0;
  }, [canonicalPortfolioId, loading, error, positions]);

  return (
    <PageShell
      header={
        <PageHeader
          title="Performance"
          subtitle="Portfolio performance"
          bottom={<Divider />}
        />
      }
    >
        {loading ? (
          <CenteredState>
            <LoadingState />
          </CenteredState>
        ) : canonicalPortfolioId === null || isGenuinelyEmpty ? (
          <CenteredState>
            <div className="text-center">
              <p className="font-ui text-lg font-semibold text-zinc-400">
                {canonicalPortfolioId === null
                  ? "No portfolio available."
                  : "No positions yet"}
              </p>
              <p className="mt-2 text-sm text-zinc-500">
                {canonicalPortfolioId === null
                  ? "Select or create a portfolio to begin."
                  : "Add positions to start tracking your portfolio performance."}
              </p>
            </div>
          </CenteredState>
        ) : (
         <div className="min-h-0 flex-1">
           <div className="min-h-0 flex-1 px-5 sm:px-7 pb-5 sm:pb-7 w-11/12 mx-auto">

            {/* Top Section: Ultra-Compact & Elegant Summary Card */}
            <motion.div
                className="mb-5 relative overflow-hidden rounded-xl border border-zinc-800/40 bg-zinc-900/20 p-4 lg:p-5 shadow-sm transition-colors duration-300 hover:bg-zinc-900/30 group"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Subtle reactive ambient glow */}
              <div
                  className="absolute -top-24 -left-24 w-48 h-48 rounded-full blur-[60px] opacity-[0.12] pointer-events-none transition-colors duration-1000"
                  style={{ backgroundColor: heroColor }}
              />

               {error ? (
                   <div className="space-y-1 relative z-10">
                     <p className="text-sm font-medium text-rose-400">Unable to load</p>
                     <p className="text-xs text-zinc-500">{error}</p>
                   </div>
               ) : summary ? (
                  <div className="relative z-10 flex flex-col md:flex-row gap-5 md:gap-6 items-center md:items-center">

                    {/* Left: Hero Section */}
                    <div className="flex flex-col items-center md:items-start shrink-0 md:w-[180px]">
                      {/* Header row matched exactly to the Brief section style */}
                      <div className="mb-2 flex items-baseline gap-2.5 pl-0.5">
                      <span
                          className="font-display leading-none"
                          style={{
                              fontSize: "15px",
                              color: GOLD, // Swap to heroColor if you want the symbol to match the return color
                          }}
                      >
                        §
                      </span>
                        <span className="text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                        Period Return
                      </span>
                      </div>

                      {/* Metric values */}
                       <p
                           className="font-display text-3xl font-light leading-none tracking-[0.02em] tabular-nums"
                           style={{ color: heroColor }}
                       >
                         {summary.portfolioReturn != null
                           ? formatPercent(summary.portfolioReturn, { sign: "always", decimals: 2 })
                           : "—"}
                       </p>
                      <p className="mt-1.5 text-[11px] font-data text-zinc-400 [font-variant-numeric:tabular-nums]">
                      <span style={{ color: heroColor }} className="font-medium">
                        {formatAccountingMoney(summary.totalPnL, { sign: "always" })}
                      </span>{" "}
                        net
                      </p>
                    </div>

                    {/* Elegant Fading Divider */}
                    <div className="hidden md:block w-px h-12 bg-gradient-to-b from-transparent via-zinc-700/50 to-transparent self-center"></div>
                    <div className="block md:hidden h-px w-1/2 bg-gradient-to-r from-transparent via-zinc-700/50 to-transparent self-center"></div>

                    {/* Right: Refined Stats Grid */}
                    <div className="flex-1 w-full grid grid-cols-2 lg:grid-cols-5 gap-x-4 gap-y-4 items-center">

                      {/* Current Value */}
                      <div className="flex flex-col items-center md:items-start group/stat">
                        <p className="text-[9px] uppercase tracking-[0.1em] text-zinc-500 mb-1 transition-colors group-hover/stat:text-zinc-400">Current Value</p>
                        <p className="text-base font-data font-medium text-zinc-100 tabular-nums">
                          {formatAccountingMoney(summary.endValue)}
                        </p>
                      </div>

                      {/* Best Period */}
                      <div className="flex flex-col items-center md:items-start group/stat">
                        <div className="flex items-center gap-1.5 mb-1">
                          <div className="h-1 w-1 rounded-full bg-emerald-500/80 shadow-[0_0_6px_rgba(16,185,129,0.5)] opacity-0 md:opacity-100" />
                          <p className="text-[9px] uppercase tracking-[0.1em] text-zinc-500 transition-colors group-hover/stat:text-zinc-400">Best Period</p>
                        </div>
                        <p className="text-base font-data font-medium tabular-nums" style={{ color: POSITIVE }}>
                          {formatPercent(summary.bestPeriod.percent, { sign: "always", decimals: 2 })}
                        </p>
                      </div>

                      {/* Worst Period */}
                      <div className="flex flex-col items-center md:items-start group/stat">
                        <div className="flex items-center gap-1.5 mb-1">
                          <div className="h-1 w-1 rounded-full bg-rose-500/80 shadow-[0_0_6px_rgba(225,29,72,0.5)] opacity-0 md:opacity-100" />
                          <p className="text-[9px] uppercase tracking-[0.1em] text-zinc-500 transition-colors group-hover/stat:text-zinc-400">Worst Period</p>
                        </div>
                        <p className="text-base font-data font-medium tabular-nums" style={{ color: NEGATIVE }}>
                          {formatPercent(summary.worstPeriod.percent, { sign: "always", decimals: 2 })}
                        </p>
                      </div>

                      {/* Win Rate */}
                      <div className="flex flex-col items-center md:items-start group/stat w-full max-w-[100px] mx-auto md:mx-0">
                        <div className="flex items-center justify-between w-full mb-1">
                          <p className="text-[9px] uppercase tracking-[0.1em] text-zinc-500 transition-colors group-hover/stat:text-zinc-400">Win Rate</p>
                          <span className="text-[8px] text-zinc-600 font-mono">{summary.periodsCount}p</span>
                        </div>
                        <div className="w-full">
                        <p className="text-base font-data font-medium text-zinc-100 tabular-nums mb-1 leading-none text-center md:text-left">
                          {summary.winRate.toFixed(0)}%
                          </p>
                          <div className="h-[2px] w-full bg-zinc-800/80 rounded-full overflow-hidden">
                            <div
                                className="h-full rounded-full transition-all duration-1000 ease-out"
                                style={{
                                  width: `${summary.winRate}%`,
                                  backgroundColor: summary.winRate > 50 ? POSITIVE : TEXT_FAINT
                                }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Lifetime P&L */}
                      <div className="flex flex-col items-center md:items-start group/stat">
                        <p className="text-[9px] uppercase tracking-[0.1em] text-zinc-500 mb-1 transition-colors group-hover/stat:text-zinc-400">Lifetime P&amp;L</p>
                        <p className="text-base font-data font-medium tabular-nums" style={{
                          color: summary.lifetimePnl !== null
                            ? summary.lifetimePnl > 0 ? POSITIVE : summary.lifetimePnl < 0 ? NEGATIVE : TEXT_FAINT
                            : TEXT
                        }}>
                          {summary.lifetimePnl !== null
                            ? formatAccountingMoney(summary.lifetimePnl, { sign: "always" })
                            : "—"}
                        </p>
                      </div>

                    </div>
                  </div>
              ) : null}
            </motion.div>

          {/* Chart card — controls now live in the card header as pill tabs */}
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
            <div className="rounded-xl border border-zinc-800/40 bg-zinc-900/20 p-6 transition-colors duration-200 hover:bg-zinc-900/30">
              <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
                <p className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">
                  Period P&amp;L
                </p>
                <div className="flex items-center gap-3 flex-wrap">
                  <PillTabs
                    options={[...GRANULARITY_OPTIONS]}
                    value={granularity}
                    onChange={(v) => handleGranularityChange(v as Granularity)}
                    disabledOptions={[
                      ...GRANULARITY_OPTIONS.filter(
                        (g) => !allowedGranularities.includes(g),
                      ),
                    ]}
                  />
                  <PillTabs
                    options={[...RANGE_OPTIONS]}
                    value={range}
                    onChange={(v) => handleRangeChange(v as RangeOption)}
                  />
                </div>
                </div>

                {returnData?.cash_flow_completeness !== "complete" ? (
                  <div className="mb-4 rounded border border-zinc-800 bg-zinc-900/40 p-3 text-sm text-zinc-300">
                    <p>
                      Portfolio performance is unavailable because external cash-flow history is marked{" "}
                      {returnData?.cash_flow_completeness ?? "unknown"}.
                    </p>
                    {completenessError ? (
                      <p className="mt-2 text-xs text-rose-400">{completenessError}</p>
                    ) : null}
                    <div className="mt-2 flex gap-2">
                      <input
                        type="date"
                        value={completeFrom}
                        onChange={(e) => setCompleteFrom(e.target.value)}
                        className="rounded bg-zinc-800 px-2 py-1 text-xs"
                      />
                      <input
                        type="date"
                        value={completeThrough}
                        onChange={(e) => setCompleteThrough(e.target.value)}
                        className="rounded bg-zinc-800 px-2 py-1 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={completenessUpdating || !completeFrom || !completeThrough || completeFrom > completeThrough}
                      onClick={async () => {
                        if (!canonicalPortfolioId || !returnData) return;
                        const targetPortfolioId = canonicalPortfolioId;
                        setCompletenessUpdating(true);
                        setCompletenessError(null);
                        try {
                          await setCashFlowCompleteness(
                            targetPortfolioId,
                            "complete",
                            completeFrom,
                            completeThrough
                          );
                          if (targetPortfolioId !== canonicalPortfolioId) return;
                          setCompletenessTick((k: number) => k + 1);
                        } catch (err) {
                          if (targetPortfolioId !== canonicalPortfolioId) return;
                          const norm = normalizeError(err, { operation: "cash-flow completeness" });
                          setCompletenessError(norm.userMessage);
                        } finally {
                          if (targetPortfolioId === canonicalPortfolioId) {
                            setCompletenessUpdating(false);
                          }
                        }
                      }}
                      className="mt-2 rounded bg-zinc-800 px-3 py-1 text-xs"
                    >
                      Mark complete
                    </button>
                    <button
                      type="button"
                      disabled={completenessUpdating}
                    onClick={async () => {
                      if (!canonicalPortfolioId) return;
                      const targetPortfolioId = canonicalPortfolioId;
                      setCompletenessUpdating(true);
                      setCompletenessError(null);
                      try {
                        await setCashFlowCompleteness(targetPortfolioId, "unknown", null, null);
                        if (targetPortfolioId !== canonicalPortfolioId) return;
                        setCompletenessTick((k: number) => k + 1);
                      } catch (err) {
                        if (targetPortfolioId !== canonicalPortfolioId) return;
                        const norm = normalizeError(err, { operation: "cash-flow completeness" });
                        setCompletenessError(norm.userMessage);
                      } finally {
                        if (targetPortfolioId === canonicalPortfolioId) {
                          setCompletenessUpdating(false);
                        }
                      }
                    }}
                      className="mt-2 ml-2 rounded bg-zinc-800 px-3 py-1 text-xs"
                    >
                      Mark unknown
                    </button>
                    <button
                      type="button"
                      disabled={completenessUpdating}
                    onClick={async () => {
                      if (!canonicalPortfolioId) return;
                      const targetPortfolioId = canonicalPortfolioId;
                      setCompletenessUpdating(true);
                      setCompletenessError(null);
                      try {
                        await setCashFlowCompleteness(targetPortfolioId, "incomplete", null, null);
                        if (targetPortfolioId !== canonicalPortfolioId) return;
                        setCompletenessTick((k: number) => k + 1);
                      } catch (err) {
                        if (targetPortfolioId !== canonicalPortfolioId) return;
                        const norm = normalizeError(err, { operation: "cash-flow completeness" });
                        setCompletenessError(norm.userMessage);
                      } finally {
                        if (targetPortfolioId === canonicalPortfolioId) {
                          setCompletenessUpdating(false);
                        }
                      }
                    }}
                      className="mt-2 ml-2 rounded bg-zinc-800 px-3 py-1 text-xs"
                    >
                      Mark incomplete
                    </button>
                  </div>
                ) : null}

                {error ? (
                <div className="h-[360px] flex items-center justify-center text-center sm:h-[440px]">
                  <div>
                    <p className="text-sm text-rose-400">
                      Unable to load portfolio performance
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">{error}</p>
                  </div>
                </div>
              ) : periodPnL.length === 0 ? (
                <div className="h-[360px] flex items-center justify-center text-center sm:h-[440px]">
                  <p className="text-sm text-zinc-500">
                    No performance data available for this period.
                  </p>
                </div>
              ) : (
                <div className="relative h-[360px] sm:h-[440px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={periodPnL}
                      margin={{ top: 8, right: 4, left: 8, bottom: 0 }}
                    >
                      <YAxis
                        domain={[axisDomain.min, axisDomain.max]}
                        tick={{ fill: TEXT_FAINT, fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => `${v}%`}
                        ticks={generateTicks(axisDomain)}
                        width={48}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: TEXT_FAINT, fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={formatXAxisTick}
                        interval={50}
                        minTickGap={10}
                        height={28}
                      />
                      <ReferenceLine y={0} stroke={DIVIDER} strokeWidth={1} />
                      <ReferenceLine
                        y={axisDomain.max}
                        stroke={DIVIDER}
                        strokeWidth={0.5}
                        opacity={0.3}
                      />
                      <ReferenceLine
                        y={axisDomain.min}
                        stroke={DIVIDER}
                        strokeWidth={0.5}
                        opacity={0.3}
                      />
                      <Tooltip
                        content={<PerformanceTooltip />}
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        isAnimationActive={true}
                      />
                      <Bar
                        dataKey="percent"
                        isAnimationActive={true}
                        animationDuration={450}
                        animationEasing="ease-out"
                        maxBarSize={80}
                        radius={[3, 3, 0, 0]}
                      >
                        {periodPnL.map((entry, idx) => {
                          return (
                            <Cell
                              key={`bar-${idx}`}
                              fill={getBarColor(entry.pnl)}
                              strokeWidth={0}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </motion.div>

          {/* Ledger card */}
          {periodPnL.length > 0 && !loading && !error && (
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
                <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/40">
                  <p className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">
                    Ledger
                  </p>
                  <span className="text-[10px] text-zinc-500">
                    {summary && `${summary.periodsCount} periods`}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <div className="grid grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)_110px_130px] items-center gap-4 px-5 py-3 border-b border-zinc-800/40">
                    <span className="font-ui text-[10px] uppercase tracking-[0.1em] text-zinc-500">
                      Period
                    </span>
                    <span className="font-ui text-[10px] uppercase tracking-[0.1em] text-zinc-500">
                      Start Value
                    </span>
                    <span className="font-ui text-[10px] uppercase tracking-[0.1em] text-zinc-500">
                      Value
                    </span>
                    <span className="font-ui text-[10px] uppercase tracking-[0.1em] text-zinc-500 text-right">
                      Return
                    </span>
                    <span className="font-ui text-[10px] uppercase tracking-[0.1em] text-zinc-500 text-right">
                      P&amp;L
                    </span>
                  </div>

                  {periodPnL
                    .slice()
                    .reverse()
                    .map((p, i) => {
                      const color =
                        p.pnl > 0
                          ? POSITIVE
                          : p.pnl < 0
                            ? NEGATIVE
                            : TEXT_FAINT;
                      const isLast = i === periodPnL.length - 1;
                      return (
                        <motion.div
                          key={p.key}
                          layout
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{
                            duration: 0.32,
                            ease: [0.22, 1, 0.36, 1],
                            delay: i * 0.012,
                          }}
                          className="ledger-row group relative grid grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)_110px_130px] items-center gap-4 px-5 py-3 transition-colors duration-150"
                          style={{
                            borderBottom: isLast
                              ? "none"
                              : `1px solid rgba(63, 63, 70, 0.4)`,
                          }}
                        >
                          <span className="font-mono text-sm text-zinc-400 [font-variant-numeric:tabular-nums]">
                            {p.label}
                          </span>
                          <span className="font-mono text-sm text-zinc-400 [font-variant-numeric:tabular-nums]">
                            {formatAccountingMoney(p.startValue)}
                          </span>
                          <span className="font-mono text-sm text-zinc-100 [font-variant-numeric:tabular-nums]">
                            {formatAccountingMoney(p.value)}
                          </span>
                          <span
                            className="font-mono text-sm text-right [font-variant-numeric:tabular-nums]"
                            style={{ color }}
                          >
                            {formatPercent(p.percent, {
                              sign: "always",
                              decimals: 2,
                            })}
                          </span>
                          <span
                            className="font-mono text-sm text-right [font-variant-numeric:tabular-nums]"
                            style={{ color }}
                          >
                            {formatAccountingMoney(p.pnl, { sign: "always" })}
                          </span>

                          <div
                            className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                            style={{
                              backgroundColor: "rgba(255, 255, 255, 0.02)",
                            }}
                          />
                        </motion.div>
                      );
                    })}
                </div>
              </div>
            </motion.div>
          )}
            <div aria-hidden="true" className="h-20 shrink-0" />
        </div>
      </div>
      )}
    </PageShell>
  );
}
