import { useState, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from "react";
import { Bookmark, TrendingUp, Building2, ChevronLeft, Coins, ArrowLeftRight, Tag, Activity, BarChart3, CandlestickChart, ArrowUpDown, Info } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { getAssetDetails, candlesToChartPoints, handleMarketDataError } from "@/lib/assetService";
import { getTimeRanges, getInitialRange, type TimeRange, type AssetDetails, type ChartPoint } from "@/types";
import { AssetLogo } from "./AssetLogo";
import { ZantheaTooltip } from "./shared/ZantheaTooltip";
import { LoadingState } from "./shared/LoadingState";
import { PageShell } from "@/components/shared/PageShell";
import { MarketStatusBadge } from "@/components/ui/MarketStatusBadge";
import { getAssetIdentityKey, formatExchangeName } from "@/lib/utils";
import { normalizeError } from "@/lib/appError";
import {
  formatMarketMoney,
  formatAdaptiveMarketPrice,
  formatPercent,
  formatNumber,
  formatExactVolume,
} from "@/lib/format";
import type { CurrencyCode, MoneyUnit } from "@/types";

const INITIAL_RANGE: TimeRange = "1W";

interface AssetDetailPageProps {
  asset: AssetDetails | null;
  initialHistory: ChartPoint[] | null;
  isLoadingHistory: boolean;
  onBack: () => void;
  onNavigateAway?: () => void;
  isWatchlisted: boolean;
  onAddToWatchlist: () => Promise<void>;
  onRemoveFromWatchlist: () => Promise<void>;
  onRefreshWatchlist: () => Promise<void>;
  showNotification: (type: "success" | "error" | "info", message: string) => void;
}

export interface AssetDetailPageHandle {
  triggerExit: () => void;
}

function useAssetRange(asset: AssetDetails | null, setSelectedRange: (range: TimeRange) => void) {
  const initialRange = asset ? getInitialRange(asset.asset.asset_type) : INITIAL_RANGE;
  const initialRangeRef = useRef(initialRange);
  initialRangeRef.current = initialRange;

  const assetKey = asset ? getAssetIdentityKey(asset.asset) : null;
  const prevAssetKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (assetKey !== prevAssetKeyRef.current) {
      prevAssetKeyRef.current = assetKey;
      setSelectedRange(initialRangeRef.current);
    }
  }, [assetKey, setSelectedRange]);

  return { initialRangeRef };
}

const CustomTooltip = ({ active, payload, currency, unit }: { active?: boolean; payload?: any[]; currency: CurrencyCode | null; unit: MoneyUnit | null }) => {
  if (active && payload && payload[0]) {
    const data = payload[0].payload;
    return (
        <div className="rounded-lg border border-zinc-600 bg-zinc-900/95 px-3 py-2">
          <p className="font-data text-xs font-semibold text-zinc-100">{data.date}</p>
          <p className="mt-1 font-data text-xs text-zinc-400">{formatAdaptiveMarketPrice(data.value, currency, unit ?? "Standard")}</p>
        </div>
    );
  }
  return null;
};

function formatMarketCap(value: number | null | undefined, currency: CurrencyCode | null, unit: MoneyUnit | null): string | null {
  if (value == null || value <= 0) return null;
  return formatMarketMoney(value, currency, unit ?? "Standard", { compact: true });
}

function getMarketCapCategory(marketCap: number | null | undefined): string | null {
  if (marketCap == null || !Number.isFinite(marketCap) || marketCap <= 0) return null;
  const abs = Math.abs(marketCap);
  if (abs >= 200_000_000_000) return "MEGA";
  if (abs >= 10_000_000_000) return "LARGE";
  if (abs >= 2_000_000_000) return "MID";
  if (abs >= 250_000_000) return "SMALL";
  if (abs >= 50_000_000) return "MICRO";
  return "NANO-CAP";
}

function formatMarketCapWithCategory(value: number | null | undefined, currency: CurrencyCode | null, unit: MoneyUnit | null): React.ReactNode {
  if (value == null || value <= 0) return null;
  const category = getMarketCapCategory(value);
  const formatted = formatMarketCap(value, currency, unit);
  if (!formatted || !category) return formatted;
  return (
    <div className="flex items-center gap-1.5">
      <span className="font-ui text-[8px] font-medium uppercase tracking-[0.055em] text-zinc-500">
        {category}
      </span>
      <span className="h-[3px] w-[3px] flex-shrink-0 rounded-full bg-zinc-500" />
      <span className="font-data text-[15px] font-semibold text-zinc-100">
        {formatted}
      </span>
    </div>
  );
}

function metricGridCols(count: number): string {
  if (count <= 2) return "grid-cols-4";
  if (count === 3) return "grid-cols-3";
  if (count === 4) return "grid-cols-4";
  if (count === 5) return "grid-cols-5";
  if (count === 6) return "grid-cols-3";
  if (count === 7) return "grid-cols-4";
  if (count === 8) return "grid-cols-4";
  if (count === 9) return "grid-cols-3";
  return "grid-cols-4";
}

function SectionHeader({ icon: Icon, title }: { icon: any, title: string }) {
  return (
      <div className="flex items-center gap-2 mb-1.5">
        <Icon className="h-3 w-3 text-zinc-400" />
        <h3 className="font-ui text-[11px] font-semibold uppercase tracking-wider text-zinc-300">{title}</h3>
      </div>
  );
}

function MetricItem({ label, value, valueClass = "text-zinc-100", accentClass, children }: { label: string; value: React.ReactNode; valueClass?: string; accentClass?: string; children?: React.ReactNode }) {
  return (
    <div className={`flex items-center justify-between gap-3 rounded-lg bg-zinc-900/50 px-3 py-2 ${accentClass || ""}`}>
      <div className="flex items-center gap-1 font-ui text-[10px] font-medium uppercase tracking-wide text-zinc-500">
        {label}
        {children}
      </div>
      <div className={`font-data text-[15px] font-semibold ${valueClass}`}>{value}</div>
    </div>
  );
}

const BETA_COLORS = {
  steady: "#10B981",
  normal: "#D4A72C",
  heightened: "#E5484D",
  strong: "#E5484D",
} as const;

const BETA_LABELS = {
  steady: "STEADY MOVEMENT",
  normal: "NORMAL MARKET SENSITIVITY",
  heightened: "HEIGHTENED SENSITIVITY",
  strong: "STRONG MARKET SENSITIVITY",
} as const;

type BetaTier = keyof typeof BETA_COLORS;

function classifyBeta(magnitude: number): BetaTier {
  if (magnitude < 0.80) return "steady";
  if (magnitude < 1.20) return "normal";
  if (magnitude < 1.50) return "heightened";
  return "strong";
}

function BetaSensitivity({ beta }: { beta: number | null | undefined }) {
  if (beta == null || !Number.isFinite(beta)) return null;

  const magnitude = Math.abs(beta);
  const tier = classifyBeta(magnitude);
  const color = BETA_COLORS[tier];
  const label = BETA_LABELS[tier];

  const visualizationBeta = Math.min(magnitude, 2);
  const filledBars = Math.max(0, Math.min(7, Math.round((visualizationBeta / 2) * 7)));

  const barHeights = [4, 7, 10, 13, 16, 19, 22];

  return (
    <div className="flex items-center gap-1.5">
      <span className="font-ui text-[8px] font-medium uppercase tracking-[0.055em] text-zinc-500">
        {label}
      </span>
      <div className="flex items-center gap-[3px]">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[2px]"
            style={{
              width: "5px",
              height: `${barHeights[i]}px`,
              backgroundColor: i < filledBars ? color : "rgba(113, 113, 122, 0.24)",
            }}
          />
        ))}
      </div>
      <span className="h-[3px] w-[3px] flex-shrink-0 rounded-full bg-zinc-500" />
      <span className="font-data text-[15px] font-semibold text-zinc-100">
        {formatNumber(beta, { decimals: 2 })}
      </span>
    </div>
  );
}

export function MarketSnapshotSection({ item }: { item: AssetDetails }) {
  const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
  const isCrypto = item.asset.asset_type === "Crypto";

  if (isCrypto) {
    const metrics = [
      {
        label: "Market Cap Rank",
        value: item.market_rank != null ? `#${item.market_rank}` : null
      },
      {
        label: "Market Cap",
        value: formatMarketCapWithCategory(item.market_cap, item.market_cap_currency ?? item.currency, item.unit),
      },
      {
        label: "Fully Diluted Valuation (FDV)",
        value: (() => {
          const val = item.fully_diluted_valuation ?? item.fdv;
          return formatMarketCap(val ?? null, item.currency, item.unit);
        })(),
      },
      {
        label: "24h Volume",
        value: item.volume != null && item.volume > 0
          ? formatExactVolume(item.volume)
          : null,
      },
    ].filter(m => m.value !== null && m.value !== "");

    if (metrics.length === 0) return null;

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
          <SectionHeader icon={Activity} title="Market Overview" />
          <div className={`grid ${metricGridCols(metrics.length)} gap-1.5`}>
            {metrics.map((m) => (
                <MetricItem key={m.label} label={m.label} value={m.value} />
            ))}
          </div>
        </div>
    );
  }

  if (!isStockOrEtf) return null;

  const fundamentals = [
    {
      label: "P/E Ratio",
      value: item.pe_ratio != null ? formatNumber(item.pe_ratio, { decimals: 2 }) : null,
    },
    {
      label: "Forward P/E",
      value: item.forward_pe != null ? formatNumber(item.forward_pe, { decimals: 2 }) : null,
    },
    {
      label: "EPS",
      value: item.eps != null ? formatMarketMoney(item.eps, item.currency, item.unit ?? "Standard", { decimals: 2 }) : null,
    },
    {
      label: "Dividend Yield",
      value: item.dividend_yield != null
          ? formatPercent(item.dividend_yield, { decimals: 2 })
          : null,
    },
    {
      label: "Shares Outstanding",
      value: item.shares_outstanding != null ? formatNumber(item.shares_outstanding, { compact: true }) : null,
    },
    {
      label: "EV/Revenue",
      value: item.ev_revenue != null ? formatNumber(item.ev_revenue, { decimals: 2 }) : null,
    },
    {
      label: "EV/EBITDA",
      value: item.ev_ebitda != null ? formatNumber(item.ev_ebitda, { decimals: 2 }) : null,
    },
    {
      label: "Gross Margin",
      value: item.gross_margin != null
          ? formatPercent(item.gross_margin, { decimals: 1 })
          : null,
    },
    {
      label: "Operating Margin",
      value: item.operating_margin != null
          ? formatPercent(item.operating_margin, { decimals: 1 })
          : null,
    },
    {
      label: "Net Profit Margin",
      value: item.net_profit_margin != null
          ? formatPercent(item.net_profit_margin, { decimals: 1 })
          : null,
    },
    {
      label: "Revenue Growth (YoY)",
      value: item.revenue_growth_yoy != null
          ? formatPercent(item.revenue_growth_yoy, { decimals: 1 })
          : null,
    },
    {
      label: "EPS Growth (YoY)",
      value: item.eps_growth_yoy != null
          ? formatPercent(item.eps_growth_yoy, { decimals: 1 })
          : null,
    },
  ].filter(m => m.value !== null && m.value !== "");

  const snapshotMetrics = [
      {
        label: "Market Cap",
        value: formatMarketCapWithCategory(item.market_cap, item.market_cap_currency ?? item.currency, item.unit),
      },
      ...fundamentals,
  ];

  const activeMetrics = snapshotMetrics.filter(m => m.value !== null && m.value !== "");

  if (activeMetrics.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={BarChart3} title="Market & Fundamentals" />
        <div className={`grid ${metricGridCols(activeMetrics.length)} gap-1.5`}>
          {activeMetrics.map((m) => (
            <MetricItem key={m.label} label={m.label} value={m.value} valueClass={(m as any).valueClass || "text-zinc-100"} accentClass={(m as any).accentClass} />
          ))}
        </div>
      </div>
  );
}

export function FinancialHealthSection({ item }: { item: AssetDetails }) {
  const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
  if (!isStockOrEtf) return null;

  const metrics = [
    {
      label: "Beta",
      value: item.beta != null ? <BetaSensitivity beta={item.beta} /> : null,    },
    {
      label: "Current Ratio",
      value: item.current_ratio != null ? formatNumber(item.current_ratio, { decimals: 2 }) : null,
    },
    {
      label: "Debt/Equity Ratio",
      value: item.debt_equity_ratio != null ? formatNumber(item.debt_equity_ratio, { decimals: 2 }) : null,
    },
  ].filter(m => m.value !== null && m.value !== "");

  if (metrics.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={Activity} title="Financial Health & Risk" />
        <div className={`grid ${metricGridCols(metrics.length)} gap-1.5`}>
          {metrics.map((m) => (
            <MetricItem key={m.label} label={m.label} value={m.value} valueClass={(m as any).valueClass || "text-zinc-100"} accentClass={(m as any).accentClass} />
          ))}
        </div>
      </div>
  );
}

function TradingMetricsSection({ item }: { item: AssetDetails }) {
  const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
  const isCommodity = item.asset.asset_type === "Commodity";
  const isCrypto = item.asset.asset_type === "Crypto";
  if (!isStockOrEtf && !isCommodity && !isCrypto) return null;

  const latestCandle = item.candles.length > 0 ? item.candles[item.candles.length - 1] : null;

  const volumeLabel = isCrypto ? "24H Volume" : "Volume";

  const metrics = [
    {
      label: "Open",
      value: latestCandle?.open != null
        ? formatAdaptiveMarketPrice(latestCandle.open, item.currency, item.unit ?? "Standard")
        : null,
    },
    {
      label: "Previous Close",
      value: item.previous_close != null
        ? formatAdaptiveMarketPrice(item.previous_close, item.currency, item.unit ?? "Standard")
        : null,
    },
    ...(isCrypto ? [] : [{
      label: "Day High",
      value: latestCandle?.high != null
        ? formatAdaptiveMarketPrice(latestCandle.high, item.currency, item.unit ?? "Standard")
        : null,
    }, {
      label: "Day Low",
      value: latestCandle?.low != null
        ? formatAdaptiveMarketPrice(latestCandle.low, item.currency, item.unit ?? "Standard")
        : null,
    }]),
    ...(isCrypto ? [] : [{
      label: volumeLabel,
      value: item.volume != null && item.volume > 0
        ? formatExactVolume(item.volume)
        : null,
    }]),
  ].filter(m => m.value != null);

  if (metrics.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={CandlestickChart} title="Trading Metrics" />
        <div className={`grid ${metricGridCols(metrics.length)} gap-1.5`}>
          {metrics.map((m) => (
              <MetricItem key={m.label} label={m.label} value={m.value} />
          ))}
        </div>
      </div>
  );
}

export function FiftyTwoWeekRangeSection({ item }: { item: AssetDetails }) {
  if (item.asset.asset_type === "Crypto") return null;

  const high = item.week_52_high;
  const low = item.week_52_low;
  const price = item.quote?.price ?? item.current_price;

  if (high == null || low == null || price == null) return null;
  if (high <= low) return null;

  const range = high - low;
  const position = Math.max(0, Math.min(1, (price - low) / range));
  const pctOfRange = ((price - low) / range) * 100;
  const fromLow = price - low;
  const fromHigh = price - high;

  const formatDelta = (val: number) => {
    return formatMarketMoney(val, item.currency, item.unit ?? "Standard", { sign: "always" });
  };

  const fromLowClass = fromLow < 0 ? "text-rose-500" : fromLow > 0 ? "text-emerald-500" : "text-zinc-200";
  const fromHighClass = fromHigh > 0 ? "text-emerald-500" : fromHigh < 0 ? "text-rose-500" : "text-zinc-200";
  const fromLowAccentClass = fromLow < 0 ? "border-l-2 border-rose-500/60" : fromLow > 0 ? "border-l-2 border-emerald-500/60" : "border-l-2 border-zinc-500/60";
  const fromHighAccentClass = fromHigh > 0 ? "border-l-2 border-emerald-500/60" : fromHigh < 0 ? "border-l-2 border-rose-500/60" : "border-l-2 border-zinc-500/60";

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={ArrowUpDown} title="52-Week Range" />
        <div className="space-y-2">
          <div className="relative h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-zinc-700 to-amber-500/60" style={{ width: `${position * 100}%` }} />
            <div
                className="absolute inset-y-0 w-1 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                style={{ left: `calc(${position * 100}% - 2px)` }}
            />
          </div>
          <div className="flex justify-between font-data text-xs text-zinc-400">
            <span>{formatAdaptiveMarketPrice(low, item.currency, item.unit ?? "Standard")}</span>
            <span>{formatAdaptiveMarketPrice(high, item.currency, item.unit ?? "Standard")}</span>
          </div>
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <MetricItem label="Range %" value={formatPercent(pctOfRange, { decimals: 1 })} valueClass="text-zinc-200" />
              <MetricItem
                label="From 52W Low"
                value={formatDelta(fromLow)}
                valueClass={fromLowClass}
                accentClass={fromLowAccentClass}
              >
                {price <= low && (
                  <MarketStatusBadge>AT 52W LOW</MarketStatusBadge>
                )}
              </MetricItem>
              <MetricItem
                label="From 52W High"
                value={formatDelta(fromHigh)}
                valueClass={fromHighClass}
                accentClass={fromHighAccentClass}
              >
                {fromHigh >= 0 && (
                  <MarketStatusBadge>AT 52W HIGH</MarketStatusBadge>
                )}
              </MetricItem>
            </div>
        </div>
      </div>
  );
}

function FundInformationSection({ item }: { item: AssetDetails }) {
  if (item.asset.asset_type !== "ETF") return null;

  const fields: { label: string; value: React.ReactNode }[] = [
    // All ETF-specific metadata fields below have no corresponding source in
    // AssetDetails / AssetDetailsResponse. They remain unavailable until the
    // backend provides them, and are therefore omitted.
  ];

  if (fields.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={Building2} title="Fund Information" />
        <div className={`grid ${metricGridCols(fields.length)} gap-1.5`}>
          {fields.map((f) => (
              <MetricItem key={f.label} label={f.label} value={f.value} />
          ))}
        </div>
      </div>
  );
}

function PerformanceSection({ item }: { item: AssetDetails }) {
  const performancePeriods = [
    { label: "1W", value: item.performance_1w },
    { label: "1M", value: item.performance_1m },
    { label: "3M", value: item.performance_3m },
    { label: "6M", value: item.performance_6m },
    { label: "YTD", value: item.performance_ytd },
    { label: "1Y", value: item.performance_1y },
  ].filter((p): p is { label: string; value: number } => p.value != null);

  if (performancePeriods.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={TrendingUp} title="Performance" />
        <div className={`grid ${metricGridCols(performancePeriods.length)} gap-1.5`}>
          {performancePeriods.map((period) => {
            const value = period.value;
            const valueClass = value >= 0 ? "text-emerald-500" : "text-rose-500";
            const displayValue = formatPercent(value, { sign: "always" });
            return (
                <MetricItem key={period.label} label={period.label} value={displayValue} valueClass={valueClass} />
            );
          })}
        </div>
      </div>
  );
}

function AdditionalInfoSection({ item }: { item: AssetDetails }) {
  const formatDate = (iso: string | null | undefined): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  };

  const fields = [
    { label: "Currency", value: item.asset.currency || null },
    { label: "Exchange", value: formatExchangeName(item.asset.exchange) || null },
    { label: "Asset Type", value: item.asset.asset_type || null },
    { label: "Industry", value: item.industry || null },
    { label: "IPO Date", value: formatDate(item.ipo_date) },
    { label: "Country", value: item.country || null },
  ].filter(f => f.value != null);

  if (fields.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={Info} title="Additional Information" />
        <div className={`grid ${metricGridCols(fields.length)} gap-1.5`}>
          {fields.map((field) => (
            <MetricItem key={field.label} label={field.label} value={field.value} />
          ))}
        </div>
      </div>
  );
}

function SupplyAndTradingSection({ item }: { item: AssetDetails }) {
  if (item.asset.asset_type !== "Crypto") return null;

  const totalSupply = item.total_supply;
  const circulatingSupply = item.circulating_supply;
  let supplyLiquidity: string | null = null;
  if (totalSupply != null && totalSupply > 0 && circulatingSupply != null && circulatingSupply > 0) {
    supplyLiquidity = formatPercent(((circulatingSupply / totalSupply) * 100), { decimals: 1 });
  }

  const fields = [
    { label: "Circulating Supply", value: circulatingSupply != null && circulatingSupply > 0 ? formatNumber(circulatingSupply) : null },
    { label: "Total Supply", value: totalSupply != null && totalSupply > 0 ? formatNumber(totalSupply) : null },
    { label: "Supply Liquidity", value: supplyLiquidity },
  ].filter(f => f.value != null && f.value !== "");

  if (fields.length === 0) return null;

  return (
      <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
        <SectionHeader icon={Coins} title="Supply & Trading" />
        <div className={`grid ${metricGridCols(fields.length)} gap-1.5`}>
          {fields.map((field) => (
            <MetricItem key={field.label} label={field.label} value={field.value} />
          ))}
        </div>
      </div>
  );
}

export const AssetDetailPage = forwardRef<AssetDetailPageHandle, AssetDetailPageProps>(
  ({ asset, initialHistory, isLoadingHistory, onBack, onNavigateAway, isWatchlisted, onAddToWatchlist, onRemoveFromWatchlist, onRefreshWatchlist, showNotification }: AssetDetailPageProps, ref) => {
    const [optimisticIsWatchlisted, setOptimisticIsWatchlisted] = useState(isWatchlisted);
    const [selectedRange, setSelectedRange] = useState<TimeRange>(
      asset ? getInitialRange(asset.asset.asset_type) : INITIAL_RANGE
    );
    const [rangeSeries, setRangeSeries] = useState<ChartPoint[] | null>(null);
    const [rangeLoading, setRangeLoading] = useState(false);
    const [isExiting, setIsExiting] = useState(false);
    const navigatedRef = useRef(false);
    const pastClipRef = useRef<SVGRectElement>(null);
    const futureClipRef = useRef<SVGRectElement>(null);
    const rafRef = useRef<number | null>(null);
    const { initialRangeRef } = useAssetRange(asset, setSelectedRange);

  const triggerExit = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    window.setTimeout(() => {
      if (onNavigateAway) onNavigateAway();
      else onBack();
    }, 450);
  }, [isExiting, onNavigateAway, onBack]);

  useImperativeHandle(ref, () => ({
    triggerExit,
  }), [triggerExit]);

  const handleBack = useCallback(() => {
    triggerExit();
  }, [triggerExit]);

  const handleAnimationEnd = useCallback(() => {
    if (isExiting && !navigatedRef.current) {
      navigatedRef.current = true;
      if (onNavigateAway) {
        onNavigateAway();
      } else {
        onBack();
      }
    }
  }, [isExiting, onNavigateAway, onBack]);

  useEffect(() => {
    setOptimisticIsWatchlisted(isWatchlisted);
  }, [isWatchlisted]);

  const handleWatchlistToggle = async () => {
    const previousIsWatchlisted = optimisticIsWatchlisted;
    setOptimisticIsWatchlisted(!previousIsWatchlisted);

    try {
      if (!previousIsWatchlisted) {
        await onAddToWatchlist();
      } else {
        await onRemoveFromWatchlist();
      }
      await onRefreshWatchlist();
      showNotification(
          "success",
          !previousIsWatchlisted
              ? `${asset?.asset.ticker} added to Watchlist`
              : `${asset?.asset.ticker} removed from Watchlist`,
      );
    } catch (err) {
      setOptimisticIsWatchlisted(previousIsWatchlisted);
      const norm = normalizeError(err, { operation: !previousIsWatchlisted ? "add to watchlist" : "remove from watchlist" });
      showNotification(
          "error",
          norm.userMessage,
      );
    }
  };

  if (!asset) return null;

  const dayChange = asset.quote?.change_percent != null && asset.quote?.price != null
      ? asset.quote.price * asset.quote.change_percent / 100
      : null;
  const dayChangePercent = asset.quote?.change_percent;
  const dayChangeColor = (dayChange ?? 0) >= 0 ? "text-emerald-500" : "text-rose-500";

  const availableRanges = getTimeRanges(asset.asset.asset_type);

  useEffect(() => {
    if (selectedRange === initialRangeRef.current) {
      setRangeSeries(null);
      return;
    }
    let cancelled = false;
    setRangeLoading(true);
    getAssetDetails(asset.asset.ticker, asset.asset.id, selectedRange, asset.provider || "", asset.providerId || asset.provider_id || "", asset.asset.asset_type, asset.asset.name)
        .then((details) => {
          if (!cancelled && details) {
            const points = candlesToChartPoints(details.candles);
            setRangeSeries(points);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setRangeSeries([]);
          }
          handleMarketDataError(err, showNotification);
        })
        .finally(() => {
          if (!cancelled) setRangeLoading(false);
        });
    return () => {
      cancelled = true;
    };
  }, [asset, selectedRange]);

  const activeSeries = selectedRange === initialRangeRef.current
      ? initialHistory && initialHistory.length > 0
          ? initialHistory
          : rangeSeries
      : rangeSeries;
  const loading = selectedRange === initialRangeRef.current ? isLoadingHistory : rangeLoading;

  const series = activeSeries || [];
  const parsedSeries = series.map((p) => {
    let parsed = Date.parse(p.date);
    if (Number.isNaN(parsed) && p.date.includes("T")) {
      parsed = Date.parse(`${p.date}:00`);
    }
    return { ...p, t: parsed };
  });
  const chartData = parsedSeries.filter((p) => Number.isFinite(p.t));

  const isPositive = chartData.length >= 2 ? (chartData[chartData.length - 1]?.value ?? 0) >= (chartData[0]?.value ?? 0) : false;
  const lineColor = isPositive ? "#22c55e" : "#ef4444";

  const formatXTick = (t: number) => {
    const d = new Date(t);
    if (selectedRange === "1D" || selectedRange === "1W") {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  return (
      <PageShell
        className={`zanthea-asset-detail flex flex-col min-h-0 min-w-0 overflow-hidden ${isExiting ? "animate-[assetDetailExit_420ms_cubic-bezier(0.22,1,0.36,1)_both]" : "animate-[assetDetailEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]"}`}
        onAnimationEnd={handleAnimationEnd}
        header={
          <div className="relative pt-4">
            {/* Back button — independent of centered content, anchored just left of the logo */}
            <div className="absolute right-full top-1/2 -translate-y-1/2 mr-2 sm:mr-[6px]">
              <ZantheaTooltip content="Back">
                <button
                    onClick={handleBack}
                    disabled={isExiting}
                    className="flex h-8 w-8 shrink-0 items-center justify-center text-zinc-500 transition-colors hover:text-zinc-200 disabled:opacity-50"
                    aria-label="Back to search"
                >
                  <ChevronLeft className="relative -left-8 -bottom-2 h-5 w-5" strokeWidth={2.5} />
                </button>
              </ZantheaTooltip>
            </div>


            {/* Centered content — fills the PageShell's w-11/12 mx-auto wrapper */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`h-12 w-12 shrink-0 overflow-hidden border border-zinc-800/60 bg-zinc-900/40 ${asset.asset.asset_type === "Crypto" ? "rounded-full" : "rounded-[11px]"}`}>
                  <AssetLogo asset={{ ticker: asset.asset.ticker, name: asset.asset.name, asset_type: asset.asset.asset_type, logo_url: asset.asset.logo_url } as any} size={48} shape={asset.asset.asset_type === "Crypto" ? "circle" : "square"} />
                </div>
                <div className="flex flex-col">
                  <h1
                      className="m-0 text-[20px] font-extrabold uppercase text-zinc-50 leading-none"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {asset.asset.ticker}
                  </h1>
                  <div
                      className="text-[15px] font-medium text-zinc-400 mt-1 leading-snug tracking-tight"
                      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                  >
                    {asset.asset.name}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/60 bg-zinc-900/40 px-[10px] py-[5px] text-[10px] font-ui text-zinc-500">
                  <Coins className="h-3 w-3 text-zinc-500" />
                  {asset.asset.currency || "Unknown"}
                </span>
                {asset.asset.exchange?.trim() && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/60 bg-zinc-900/40 px-[10px] py-[5px] text-[10px] font-ui text-zinc-500">
                    <ArrowLeftRight className="h-3 w-3 text-zinc-500" />
                    {formatExchangeName(asset.asset.exchange)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/60 bg-zinc-900/40 px-[10px] py-[5px] text-[10px] font-ui text-zinc-500">
                  <Tag className="h-3 w-3 text-zinc-500" />
                  {asset.asset.asset_type}
                </span>
                {asset.industry?.trim() && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/60 bg-zinc-900/40 px-[10px] py-[5px] text-[10px] font-ui text-zinc-500">
                    <Building2 className="h-3 w-3 text-zinc-500" />
                    {asset.industry}
                  </span>
                )}
                <ZantheaTooltip content={optimisticIsWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}>
                  <button
                      onClick={handleWatchlistToggle}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800/60 bg-zinc-900/40 text-zinc-500 transition-colors duration-150 hover:border-zinc-700/70 hover:bg-white/[0.04]"
                      aria-label={optimisticIsWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
                  >
                    <Bookmark
                        className={`h-4 w-4 transition-colors duration-150 ${
                            optimisticIsWatchlisted
                                ? "fill-[#8CA597] text-[#8CA597] hover:text-[#9BB3A5]"
                                : "text-zinc-500"
                        }`}
                    />
                  </button>
                </ZantheaTooltip>
              </div>
            </div>
          </div>
        }
      >
        {/* Content — scrolls via PageShell's scroll root */}
        <div className="min-h-0 flex-1">
          <div className="px-5 sm:px-7 pb-16 sm:pb-16 w-11/12 mx-auto space-y-4">
            {/* Hero Price */}
            <div className="flex items-baseline gap-4">
              <div className="font-data text-4xl font-semibold text-zinc-50 leading-none tracking-tight">
                {(() => {
                  const rawPrice = formatAdaptiveMarketPrice(asset.quote?.price ?? asset.current_price, asset.currency, asset.unit ?? "Standard");
                  const match = rawPrice.match(/^([^\d]*)([\d,]+)(\.\d+)?(.*)$/);

                  if (!match) return rawPrice;

                  const [, prefix, integerPart, decimalPart, suffix] = match;

                  return (
                      <>
                        {prefix}{integerPart}
                        {decimalPart && (
                            <span className="text-zinc-500">
                          {decimalPart}
                        </span>
                        )}
                        {suffix}
                      </>
                  );
                })()}
              </div>
              <div className={`flex items-center gap-1.5 ${dayChangeColor}`}>
               <span className="font-data text-xs font-semibold leading-none">
                  {dayChange != null && dayChangePercent != null
                      ? `${formatMarketMoney(dayChange, asset.currency, asset.unit ?? "Standard", { sign: "always" })} `
                      : ""}
               </span>
                {dayChangePercent != null && (
                    <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold [font-variant-numeric:tabular-nums] ${dayChangePercent >= 0 ? (dayChangePercent === 0 ? "bg-zinc-400/[0.06]" : "bg-emerald-500/[0.08]") : "bg-rose-500/[0.08]"}`}
                        style={{ color: dayChangePercent >= 0 ? (dayChangePercent === 0 ? "#71717a" : "#10B981") : "#E5484D" }}
                    >
                   {formatPercent(dayChangePercent, { sign: "always" })}
                 </span>
                )}
              </div>
            </div>

            {/* Chart — restored MetaModal implementation */}
            <div className="relative w-full">
              <div className="absolute right-3 bottom-full mb-4 z-14">
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04]">
                  {availableRanges.map((range) => {
                    const isActive = selectedRange === range;
                    return (
                      <button
                        key={range}
                        onClick={() => setSelectedRange(range)}
                        className="px-2.5 py-1 text-[11.5px] font-medium rounded-md transition-all duration-150"
                        style={{
                          color: isActive ? "#8ca597" : "#565550",
                          backgroundColor: isActive ? "rgba(140, 165, 151, 0.12)" : "transparent",
                        }}
                      >
                        {range}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="h-[410px] w-full">
                {loading ? (
                    <LoadingState />
                ) : chartData.length === 0 ? null : (
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={chartData}
                            margin={{ top: 12, right: 12, left: -12, bottom: 0 }}
                            onMouseMove={(e: any) => {
                              if (e?.activeCoordinate?.x != null) {
                                if (rafRef.current) cancelAnimationFrame(rafRef.current);
                                rafRef.current = requestAnimationFrame(() => {
                                  rafRef.current = null;
                                  const x = e.activeCoordinate.x;
                                  if (pastClipRef.current) {
                                    pastClipRef.current.setAttribute('x', '0');
                                    pastClipRef.current.setAttribute('width', String(x));
                                  }
                                  if (futureClipRef.current) {
                                    futureClipRef.current.setAttribute('x', String(x));
                                    futureClipRef.current.setAttribute('width', '5000');
                                  }
                                });
                              }
                            }}
                            onMouseLeave={() => {
                              if (rafRef.current) {
                                cancelAnimationFrame(rafRef.current);
                                rafRef.current = null;
                              }
                              if (pastClipRef.current) {
                                pastClipRef.current.setAttribute('x', '0');
                                pastClipRef.current.setAttribute('width', '5000');
                              }
                              if (futureClipRef.current) {
                                futureClipRef.current.setAttribute('x', '0');
                                futureClipRef.current.setAttribute('width', '0');
                              }
                            }}
                        >
                          <defs>
                            <linearGradient id={`adp-${asset.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={lineColor} stopOpacity={0.45} />
                              <stop offset="100%" stopColor={lineColor} stopOpacity={0} />
                            </linearGradient>
                            <clipPath id={`past-clip-${asset.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")}`}>
                              <rect
                                  ref={pastClipRef}
                                  x={0}
                                  y={0}
                                  width={5000}
                                  height={2000}
                              />
                            </clipPath>
                            <clipPath id={`future-clip-${asset.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")}`}>
                              <rect
                                  ref={futureClipRef}
                                  x={0}
                                  y={0}
                                  width={0}
                                  height={2000}
                              />
                            </clipPath>
                          </defs>
                          <CartesianGrid stroke="#27272a" strokeDasharray="2 6" vertical={false} />
                          <XAxis
                              dataKey="t"
                              type="number"
                              domain={["dataMin", "dataMax"]}
                              scale="time"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#71717a", fontSize: 12 }}
                              tickFormatter={formatXTick}
                              minTickGap={24}
                          />
                          <YAxis axisLine={false} tickLine={false} tick={{ fill: "#71717a", fontSize: 12 }} domain={["auto", "auto"]} tickFormatter={(val) => formatAdaptiveMarketPrice(val as number, asset.currency, asset.unit ?? "Standard")} />
                          <Tooltip content={<CustomTooltip currency={asset.currency} unit={asset.unit ?? "Standard"} />} cursor={{ stroke: "#52525b", strokeWidth: 1 }} />
                          <Area
                              type="linear"
                              dataKey="value"
                              stroke={lineColor}
                              fill={`url(#adp-${asset.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")})`}
                              strokeWidth={2}
                              dot={false}
                              activeDot={{ r: 3, fill: "#ffffff", stroke: lineColor, strokeWidth: 1 }}
                              isAnimationActive
                              animationDuration={700}
                              animationEasing="ease-out"
                              clipPath={`url(#past-clip-${asset.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")})`}
                          />
                          <Area
                              type="linear"
                              dataKey="value"
                              stroke="rgba(120, 120, 120, 0.25)"
                              fill="rgba(80, 80, 80, 0.08)"
                              strokeWidth={1.5}
                              dot={false}
                              isAnimationActive={false}
                              animationDuration={0}
                              clipPath={`url(#future-clip-${asset.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")})`}
                          />
                        </AreaChart>
                    </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Metadata sections */}
            <div className="mt-4 space-y-3">
              <MarketSnapshotSection item={asset} />
              <FinancialHealthSection item={asset} />
              <TradingMetricsSection item={asset} />
              <SupplyAndTradingSection item={asset} />
              <FiftyTwoWeekRangeSection item={asset} />
              <FundInformationSection item={asset} />
              <PerformanceSection item={asset} />
              <AdditionalInfoSection item={asset} />
            </div>


            {/* Asset Detail bottom breathing space <div className="flex flex-col">*/}
            <div aria-hidden="true" className="h-20 shrink-0" />
          </div>
        </div>
      </PageShell>
    );
  },
);
