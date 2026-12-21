import { AnimatePresence, motion } from "framer-motion";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  TrendingUp,
  ArrowUpRight,
  Minus,
  ArrowDownRight,
  TrendingDown,
  Bookmark,
  ChevronDown,
} from "lucide-react";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import type { WatchlistItem, ChartPoint, TimeRange } from "@/types";
import { getInitialRange } from "@/types";
import { WatchlistCard } from "@/components/WatchlistCard";
import { ZantheaContextMenu } from "@/components/shared/ZantheaContextMenu";
import { ZantheaTooltip } from "@/components/shared/ZantheaTooltip";
import { SegmentedToggle } from "@/components/shared/SegmentedToggle";
import { ViewModeToggle } from "@/components/shared/ViewModeToggle";
import { AssetLogo } from "@/components/AssetLogo";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageShell } from "@/components/shared/PageShell";
import { CenteredState } from "@/components/shared/CenteredState";
import { Divider } from "@/components/shared/Divider";
import { formatMarketMoney, formatAdaptiveMarketPrice } from "@/lib/format";
import { formatExchangeName, getAssetIdentityKey } from "@/lib/utils";
import { useAssetLoadingLock } from "@/context/AssetLoadingLockContext";
import {
  getAssetDetails,
  candlesToChartPoints,
  CHART_CACHE,
} from "@/lib/assetService";

type SortOption = "name" | "gainers" | "losers" | "marketCap";
type Standing = "top" | "worst" | null;

const VIEW_MODE_KEY = "zanthea.watchlist.viewMode";

const GOLD = "#D4AF37";
const POSITIVE = "#5cc794";
const NEGATIVE = "#dd6b62";
const NEUTRAL = "#71717a";

const CHIP_CLASS =
    "inline-flex items-center rounded-md border border-white/[0.07] px-2 py-0.5 font-data text-[11px] text-zinc-300 tabular-nums";

const CHIP_STYLE: React.CSSProperties = {
  backgroundImage:
      "linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0.015))",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03)",
};

const HEADER_LABEL =
    "font-ui text-[9px] font-medium uppercase tracking-[0.16em] text-zinc-500";

function fmtPct(p: number): string {
  return `${p >= 0 ? "+" : ""}${p.toFixed(2)}%`;
}

function pctColor(p: number): string {
  return p >= 0 ? POSITIVE : NEGATIVE;
}

const ASSET_TYPE_COLORS: Record<string, { main: string; glow: string; border: string; bg: string }> = {
  Crypto: {
    main: "#FBBF24",
    glow: "rgba(251, 191, 36, 0.85)",
    border: "rgba(251, 191, 36, 0.25)",
    bg: "rgba(251, 191, 36, 0.12)",
  },
  Stock: {
    main: "#60A5FA",
    glow: "rgba(96, 165, 250, 0.85)",
    border: "rgba(96, 165, 250, 0.25)",
    bg: "rgba(96, 165, 250, 0.12)",
  },
  ETF: {
    main: "#34D399",
    glow: "rgba(52, 211, 153, 0.85)",
    border: "rgba(52, 211, 153, 0.25)",
    bg: "rgba(52, 211, 153, 0.12)",
  },
  Commodity: {
    main: "#A78BFA",
    glow: "rgba(167, 139, 250, 0.85)",
    border: "rgba(167, 139, 250, 0.25)",
    bg: "rgba(167, 139, 250, 0.12)",
  },
};

const DEFAULT_TYPE_COLOR = {
  main: "#AB8A5D",
  glow: "rgba(171, 138, 93, 0.85)",
  border: "rgba(171, 138, 93, 0.25)",
  bg: "rgba(171, 138, 93, 0.12)",
};

function getTypeColor(assetType?: string) {
  return ASSET_TYPE_COLORS[assetType || ""] || DEFAULT_TYPE_COLOR;
}

function getStoredViewMode(): "grid" | "list" {
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY);
    if (stored === "grid" || stored === "list") return stored;
  } catch {}
  return "grid";
}

function persistViewMode(mode: "grid" | "list"): void {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {}
}

const SORT_LABELS: Record<SortOption, string> = {
  name: "A–Z",
  gainers: "Top gainers",
  losers: "Top losers",
  marketCap: "Market cap",
};

const TYPE_ORDER = ["Crypto", "Stock", "ETF", "Commodity"] as const;

const TYPE_PLURAL_LABELS: Record<string, string> = {
  Crypto: "Crypto",
  Stock: "Stocks",
  ETF: "ETF",
  Commodity: "Commodities",
};

function typeLabel(type: string): string {
  return TYPE_PLURAL_LABELS[type] || `${type}s`;
}

const TREND_ICONS: Record<string, React.ElementType> = {
  Surging: TrendingUp,
  Rising: ArrowUpRight,
  Stabilizing: Minus,
  Dipping: ArrowDownRight,
  Falling: TrendingDown,
};

function getTrendStyle(trend: string): React.CSSProperties {
  switch (trend) {
    case "Surging":
      return {
        backgroundColor: "rgba(92,199,148,0.09)",
        borderColor: "rgba(92,199,148,0.30)",
        color: POSITIVE,
      };
    case "Rising":
      return {
        backgroundColor: "rgba(92,199,148,0.04)",
        borderColor: "rgba(92,199,148,0.15)",
        color: "rgba(92,199,148,0.8)",
      };
    case "Dipping":
      return {
        backgroundColor: "rgba(221,107,98,0.04)",
        borderColor: "rgba(221,107,98,0.15)",
        color: "rgba(221,107,98,0.8)",
      };
    case "Falling":
      return {
        backgroundColor: "rgba(221,107,98,0.09)",
        borderColor: "rgba(221,107,98,0.30)",
        color: NEGATIVE,
      };
    default:
      return {
        backgroundColor: "rgba(113,113,122,0.10)",
        borderColor: "rgba(113,113,122,0.20)",
        color: NEUTRAL,
      };
  }
}

function getStandingStyle(standing: Standing): React.CSSProperties {
  if (standing === "top") {
    return {
      borderColor: "rgba(92,199,148,0.30)",
      backgroundColor: "rgba(92,199,148,0.10)",
      color: POSITIVE,
    };
  }
  return {
    borderColor: "rgba(221,107,98,0.30)",
    backgroundColor: "rgba(221,107,98,0.10)",
    color: NEGATIVE,
  };
}

function sortItems(items: WatchlistItem[], sort: SortOption): WatchlistItem[] {
  const copy = [...items];
  switch (sort) {
    case "name":
      return copy.sort((a, b) => a.ticker.localeCompare(b.ticker));
    case "gainers":
      return copy.sort(
          (a, b) => (b.dayGainPercent ?? -Infinity) - (a.dayGainPercent ?? -Infinity)
      );
    case "losers":
      return copy.sort(
          (a, b) => (a.dayGainPercent ?? Infinity) - (b.dayGainPercent ?? Infinity)
      );
    case "marketCap":
      return copy.sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0));
    default:
      return copy;
  }
}

function useCachedHistory(item: WatchlistItem, range: TimeRange): ChartPoint[] | null {
  const provider = item.provider || item.provider_id || "";
  const providerId = item.providerId || item.provider_id || "";
  const assetType = item.assetType || "";
  const cacheKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;

  const [history, setHistory] = useState<ChartPoint[] | null>(() => {
    if (CHART_CACHE.has(cacheKey)) {
      return CHART_CACHE.get(cacheKey)!;
    }
    return null;
  });

  useEffect(() => {
    let cancelled = false;
    if (CHART_CACHE.has(cacheKey)) {
      setHistory(CHART_CACHE.get(cacheKey)!);
      return;
    }
    getAssetDetails(
        item.ticker,
        item.assetId,
        range,
        item.provider || "",
        item.providerId || item.provider_id || "",
        item.assetType
    )
        .then((details) => {
          if (cancelled) return;
          const points = details ? candlesToChartPoints(details.candles) : [];
          if (points.length > 0) {
            CHART_CACHE.set(cacheKey, points);
          }
          setHistory(points);
        })
        .catch(() => {
          if (cancelled) return;
          setHistory([]);
        });
    return () => {
      cancelled = true;
    };
  }, [item, cacheKey, range]);

  return history;
}

function ListSparkline({ item }: { item: WatchlistItem }) {
  const range = getInitialRange(item.assetType);
  const history = useCachedHistory(item, range);

  const typeTheme = getTypeColor(item.assetType);
  const strokeColor = item.accentColor || typeTheme.main;

  const chartData = useMemo(() => {
    if (!history || history.length < 2) return [];
    const values = history.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;

    return history.map((p) => ({
      value: p.value,
      y: ((p.value - min) / span) * 96 + 2,
    }));
  }, [history]);

  const gradientId = `wl-spark-freer-${item.ticker.replace(/[^a-zA-Z0-9]/g, "")}`;

  if (!chartData.length) {
    return (
        <div className="h-9 w-full flex items-center">
          <div className="h-px w-full bg-zinc-800/40" />
        </div>
    );
  }

  return (
      <div className="h-9 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 3, right: 0, left: 0, bottom: 3 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity={0.3} />
                <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area
                type="monotone"
                dataKey="y"
                stroke={strokeColor}
                strokeWidth={1.75}
                fill={`url(#${gradientId})`}
                strokeLinecap="round"
                strokeLinejoin="round"
                isAnimationActive
                animationDuration={600}
                animationEasing="ease-out"
                dot={false}
                activeDot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
  );
}

function RowAccent({ active, assetType }: { active: boolean; assetType?: string }) {
  const theme = getTypeColor(assetType);
  return (
      <span
          className="pointer-events-none absolute left-0 top-0 bottom-0 w-[2px] rounded-r-full transition-opacity duration-200"
          style={{
            opacity: active ? 1 : 0,
            background: `linear-gradient(180deg, ${theme.glow}, ${theme.glow.replace("0.85", "0.08")})`,
            boxShadow: active ? `0 0 12px ${theme.border}` : "none",
          }}
      />
  );
}

function buildDeskNoteBriefing(
    valid: WatchlistItem[],
    advancing: WatchlistItem[],
    declining: WatchlistItem[],
    leader: WatchlistItem,
    laggard: WatchlistItem,
    avg: number
): string {
  const sentences: string[] = [];
  const total = valid.length;
  const leaderPct = leader.dayGainPercent ?? 0;
  const laggardPct = laggard.dayGainPercent ?? 0;
  const leaderName = leader.fullName || leader.name || leader.ticker;
  const laggardName = laggard.fullName || laggard.name || laggard.ticker;

  if (advancing.length > declining.length) {
    sentences.push(
        `Watchlist assets are broadly favorable today, with ${advancing.length} of ${total} names advancing and ${declining.length} slipping.`
    );
  } else if (declining.length > advancing.length) {
    sentences.push(
        `Watchlist assets are mostly softer today, with ${declining.length} of ${total} names declining against ${advancing.length} holding gains.`
    );
  } else {
    sentences.push(
        `Watchlist assets are evenly split today, with ${advancing.length} names advancing and ${declining.length} declining.`
    );
  }

  const absAvg = Math.abs(avg);
  const magnitude =
      absAvg >= 3
          ? "a sizeable move for the group"
          : absAvg >= 1
              ? "a moderate move for the group"
              : "a fairly quiet session overall";
  sentences.push(`The average change sits at ${fmtPct(avg)}, ${magnitude}.`);

  sentences.push(
      `${leader.ticker} is out in front, up ${fmtPct(leaderPct)}${
          leaderName !== leader.ticker ? ` (${leaderName})` : ""
      }.`
  );

  if (laggard.id !== leader.id) {
    sentences.push(
        `On the other end, ${laggard.ticker} is the weakest name, down ${Math.abs(
            laggardPct
        ).toFixed(2)}%${laggardName !== laggard.ticker ? ` (${laggardName})` : ""}.`
    );

    const spread = leaderPct - laggardPct;
    if (total > 2) {
      if (spread >= 6) {
        sentences.push(
            `That's a wide gap between best and worst, suggesting today's move is concentrated in a handful of names rather than broad-based.`
        );
      } else if (spread <= 1.5) {
        sentences.push(
            `Performance is tightly clustered across the board today, with little separating the strongest and weakest names.`
        );
      }
    }
  }

  return sentences.join(" ");
}

function WatchlistDeskNote({ items, filterKey }: { items: WatchlistItem[]; filterKey: string }) {
  const valid = useMemo(
      () => items.filter((i) => i.dayGainPercent != null),
      [items]
  );

  let content: React.ReactNode;

  if (valid.length === 0) {
    content = (
        <p className="text-xs text-zinc-500">
          {items.length} {items.length === 1 ? "asset" : "assets"}
        </p>
    );
  } else {
    const avg =
        valid.reduce((sum, i) => sum + (i.dayGainPercent ?? 0), 0) / valid.length;

    const advancing = valid.filter((i) => (i.dayGainPercent ?? 0) > 0);
    const declining = valid.filter((i) => (i.dayGainPercent ?? 0) < 0);

    const leader = valid.reduce((best, i) =>
        (i.dayGainPercent ?? -Infinity) > (best.dayGainPercent ?? -Infinity) ? i : best
    );
    const laggard = valid.reduce((worst, i) =>
        (i.dayGainPercent ?? Infinity) < (worst.dayGainPercent ?? Infinity) ? i : worst
    );

    const briefing = buildDeskNoteBriefing(valid, advancing, declining, leader, laggard, avg);

    content = (
        <div className="flex items-start gap-5">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex items-baseline gap-2.5 pl-0.5">
            <span
                className="font-display leading-none"
                style={{
                  fontSize: "15px",
                  color: GOLD,
                }}
            >
              §
            </span>
              <span className="text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
              Brief
            </span>
            </div>
            <p className="text-[14px] leading-relaxed text-zinc-400">
              {briefing}
            </p>
          </div>

          <div className="hidden self-stretch w-px shrink-0 bg-white/[0.07] sm:block" />

          <div className="hidden shrink-0 items-center gap-[18px] pt-[26px] sm:flex">
            <div>
              <div className="mb-1 font-ui text-[9.5px] font-semibold uppercase tracking-[0.07em] text-zinc-500">
                Avg
              </div>
              <div
                  className="font-data text-[15px] font-bold tabular-nums"
                  style={{ color: pctColor(avg) }}
              >
                {fmtPct(avg)}
              </div>
            </div>

            <div className="border-l border-white/[0.07] pl-[18px]">
              <div className="mb-1 font-ui text-[9.5px] font-semibold uppercase tracking-[0.07em] text-zinc-500">
                Adv / Dec
              </div>
              <div className="flex items-center gap-1 font-data text-[15px] font-bold tabular-nums text-zinc-100">
              <span className="inline-flex items-center gap-0.5" style={{ color: POSITIVE }}>
                {advancing.length}
                <ArrowUpRight className="h-3 w-3" strokeWidth={2.5} />
              </span>
                <span className="mx-0.5 text-zinc-600">/</span>
                <span className="inline-flex items-center gap-0.5" style={{ color: NEGATIVE }}>
                {declining.length}
                  <ArrowDownRight className="h-3 w-3" strokeWidth={2.5} />
              </span>
              </div>
            </div>

            <div className="border-l border-white/[0.07] pl-[18px]">
              <div className="mb-1 font-ui text-[9.5px] font-semibold uppercase tracking-[0.07em] text-zinc-500">
                Leader
              </div>
              <div className="font-data text-[15px] font-bold tabular-nums text-zinc-100">
                {leader.ticker}{" "}
                <span className="text-[13px]" style={{ color: pctColor(leader.dayGainPercent ?? 0) }}>
                {fmtPct(leader.dayGainPercent ?? 0)}
              </span>
              </div>
            </div>
          </div>
        </div>
    );
  }

  return (
      <AnimatePresence mode="wait">
        <motion.div
            key={filterKey}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="mb-6 rounded-xl border border-zinc-800/40 bg-zinc-900/20 px-5 py-4 transition-colors duration-200 hover:bg-zinc-900/30"
        >
          {content}
        </motion.div>
      </AnimatePresence>
  );
}

function WatchlistListHeader() {
  return (
      <div className="flex items-center px-5 pt-3 pb-2 border-b border-zinc-800/40 bg-transparent shrink-0">
        <div className="flex items-center gap-6 w-full">
          <div className="flex-1 min-w-[200px]">
            <span className={HEADER_LABEL}>Ticker &amp; name</span>
          </div>
          <div className="w-28 shrink-0 text-center">
            <span className={HEADER_LABEL}>Trend</span>
          </div>
          <div className="w-36 shrink-0 text-center hidden sm:block">
            <span className={HEADER_LABEL}>24h chart</span>
          </div>
          <div className="w-28 shrink-0 text-right">
            <span className={HEADER_LABEL}>Price / 24h</span>
          </div>
          <div className="w-32 shrink-0 text-right hidden md:block">
            <span className={HEADER_LABEL}>Market cap</span>
          </div>
          <div className="w-24 shrink-0 text-right hidden lg:block">
            <span className={HEADER_LABEL}>Exchange</span>
          </div>
          <div className="w-7 shrink-0 text-right">
            <span className="sr-only">Actions</span>
          </div>
        </div>
      </div>
  );
}

function WatchlistListItem({
                             item,
                             onOpen,
                             onRemove,
                             standing,
                             isLoading,
                             isDisabled = false,
                             marketCapShare = 0,
                           }: {
  item: WatchlistItem;
  onOpen: () => void;
  onRemove: () => void;
   standing?: Standing;
  isLoading: boolean;
  isDisabled?: boolean;
  marketCapShare?: number;
}) {
  const [removed, setRemoved] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const gainPercent = item.dayGainPercent;
  const typeTheme = getTypeColor(item.assetType);
  const isUp = (gainPercent ?? 0) >= 0;
  const changeColor = isUp ? POSITIVE : NEGATIVE;
  const TrendIcon = item.trend ? TREND_ICONS[item.trend] : null;

  const handleRemove = () => {
    setRemoved(true);
    onRemove();
  };

  return (
      <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onClick={isLoading || isDisabled ? undefined : onOpen}
          className={`relative flex items-center px-5 py-2 border-t border-zinc-800/30 cursor-pointer transition-colors duration-150 ${
              isHovered && !isDisabled ? "bg-white/[0.02]" : ""
          } ${isLoading ? "opacity-70 pointer-events-none" : ""}`}
      >
        <RowAccent active={isHovered && !isDisabled} assetType={item.assetType} />

        <div className="flex items-center gap-6 w-full">
          <div className="flex-1 min-w-[200px] flex items-center gap-3">
            <AssetLogo
                asset={
                  {
                    ticker: item.ticker,
                    name: item.name,
                    asset_type: item.assetType,
                    logo_url: item.logo_url,
                  } as any
                }
                size={22}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div
                    className="truncate text-[15px] font-bold uppercase text-zinc-50 leading-tight"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {item.ticker}
                </div>
                {standing && (
                    <span
                        className="shrink-0 rounded border px-1.5 py-0.5 text-[8px] font-mono leading-none tracking-wider font-semibold uppercase"
                        style={getStandingStyle(standing)}
                    >
                  {standing === "top" ? "▲ Top" : "▼ Worst"}
                </span>
                )}
              </div>
              <div
                  className="mt-[3px] truncate text-xs font-medium text-zinc-400 leading-none"
                  style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                {item.fullName || item.name}
              </div>
            </div>
          </div>

          <div className="w-28 shrink-0 flex items-center justify-center">
            {item.trend ? (
                <span
                    className="inline-flex h-6 items-center justify-center gap-1.5 rounded-full border px-2.5 text-[10px] font-mono font-medium tracking-tight"
                    style={getTrendStyle(item.trend)}
                >
              {TrendIcon ? <TrendIcon className="h-3 w-3" strokeWidth={1.8} /> : null}
                  {item.trend}
            </span>
            ) : (
                <span className="text-[11px] font-mono text-zinc-600">—</span>
            )}
          </div>

          <div className="w-36 shrink-0 hidden sm:flex items-center px-1">
            <ListSparkline item={item} />
          </div>

          <div className="w-28 shrink-0 flex flex-col items-end gap-[3px]">
            <p className="font-data text-[12px] font-medium text-zinc-100 tabular-nums">
              {item.currentPrice != null
                  ? formatAdaptiveMarketPrice(item.currentPrice, item.currency, item.unit)
                  : "—"}
            </p>
            {gainPercent != null ? (
                <span
                    className="inline-flex items-center rounded-md border border-white/[0.07] px-1.5 py-px font-data text-[10px] tabular-nums"
                    style={{
                      color: changeColor,
                      backgroundColor: isUp
                          ? "rgba(92,199,148,0.10)"
                          : "rgba(221,107,98,0.10)",
                      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03)",
                    }}
                >
              <span className="mr-1 text-[7px]">{isUp ? "▲" : "▼"}</span>
                  {Math.abs(gainPercent).toFixed(2)}%
            </span>
            ) : (
                <p className="font-data text-[11px] text-zinc-600">—</p>
            )}
          </div>

          <div className="w-32 shrink-0 text-right hidden md:block">
          <span className={CHIP_CLASS} style={CHIP_STYLE}>
            {item.marketCap != null
                ? formatMarketMoney(item.marketCap, item.currency, item.unit, {
                  compact: true,
                })
                : "N/A"}
            {item.marketCap != null && (
                <span
                    aria-hidden="true"
                    className="ml-2 inline-block h-[3px] w-7 overflow-hidden rounded-full bg-white/[0.08]"
                >
                <span
                    className="block h-full rounded-full opacity-80"
                    style={{
                      width: `${Math.max(4, Math.round(marketCapShare * 100))}%`,
                      backgroundColor: typeTheme.main,
                    }}
                />
              </span>
            )}
          </span>
          </div>

          <div className="w-24 shrink-0 text-right hidden lg:block">
          <span className="font-data text-[11px] text-zinc-400 truncate max-w-[95px] inline-block">
            {formatExchangeName(item.exchange) || "—"}
          </span>
          </div>

          <div className="w-7 shrink-0 flex items-center justify-end">
            <ZantheaTooltip content="Remove from Watchlist">
              <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemove();
                  }}
                  className="p-0.5 transition-colors duration-150"
                  aria-label="Remove from Watchlist"
              >
                <Bookmark
                    className={`h-4 w-4 transition-all duration-150 ${
                        removed
                            ? "text-zinc-600 hover:text-zinc-500"
                            : "fill-[#8CA597] text-[#8CA597] hover:text-[#9BB3A5]"
                    }`}
                />
              </button>
            </ZantheaTooltip>
          </div>
        </div>
      </div>
  );
}

export function Watchlist({
                            items,
                            onOpenItem,
                            onRemove,
                            onReorder,
                            loading = false,
                            error = null,
                          }: {
  items: WatchlistItem[];
  onOpenItem: (item: WatchlistItem) => Promise<void>;
  onRemove: (assetId: number | null) => void;
  onReorder: (from: number, to: number) => void;
  loading?: boolean;
  error?: string | null;
}) {
  const { assetLoading, loadingAssetKey, acquireAssetLock, releaseAssetLock } = useAssetLoadingLock();
  const [movingId, setMovingId] = useState<string | null>(null);
  const [animatingId, setAnimatingId] = useState<string | null>(null);
  const [animDirection, setAnimDirection] = useState<"left" | "right" | null>(null);
  const [sortOption, setSortOption] = useState<SortOption>("name");
  const [sortOpen, setSortOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">(getStoredViewMode);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string>("All");

  const handleMoveDone = (_id: string, from: number, to: number) => {
    onReorder(from, to);
    setAnimatingId(null);
    setAnimDirection(null);
    setMovingId(null);
  };

  const handleSortSelect = useCallback((option: SortOption) => {
    setSortOption(option);
    setSortOpen(false);
  }, []);

  const handleViewModeChange = useCallback((mode: "grid" | "list") => {
    setViewMode(mode);
    persistViewMode(mode);
  }, []);

  const handleOpenItem = useCallback(
      async (item: WatchlistItem) => {
        if (assetLoading || loadingId) return;
        if (
            !acquireAssetLock({
              ticker: item.ticker,
              name: item.name || item.ticker,
              asset_type: item.assetType,
              provider: item.provider,
              providerId: item.providerId || item.provider_id,
            })
        ) {
          return;
        }
        setLoadingId(item.id);
        try {
          await onOpenItem(item);
        } finally {
          setLoadingId(null);
          releaseAssetLock();
        }
      },
      [assetLoading, loadingId, onOpenItem]
  );

  const availableTypes = useMemo(() => {
    const present = new Set(items.map((i) => i.assetType || "Other"));
    return [
      ...TYPE_ORDER.filter((t) => present.has(t)),
      ...Array.from(present).filter((t) => !TYPE_ORDER.includes(t as any)),
    ];
  }, [items]);

  const scopedItems = useMemo(() => {
    if (selectedType === "All") return items;
    return items.filter((i) => (i.assetType || "Other") === selectedType);
  }, [items, selectedType]);

  const sortedScopedItems = useMemo(
      () => sortItems(scopedItems, sortOption),
      [scopedItems, sortOption]
  );

  const entries = useMemo(
      () =>
          sortedScopedItems.map((item) => ({
            item,
            originalIndex: items.findIndex((i) => i.id === item.id),
          })),
      [sortedScopedItems, items]
   );

  const maxMarketCap = useMemo(
      () => Math.max(0, ...scopedItems.map((i) => i.marketCap ?? 0)),
      [scopedItems]
  );

  const globalIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    entries.forEach(({ item }, idx) => map.set(item.id, idx));
    return map;
  }, [entries]);

  return (
      <PageShell
          header={
            <PageHeader
                title="Watchlist"
                subtitle="Assets you're tracking"
                right={
                  <div className="flex min-w-0 flex-wrap items-center gap-[17px]">
                    <SegmentedToggle
                        radius="rounded"
                        options={[
                          { value: "All", label: "All" },
                          ...availableTypes.map((t) => ({
                            value: t,
                            label: typeLabel(t),
                          })),
                        ]}
                        value={selectedType}
                        onChange={setSelectedType}
                        suffix={(opt) => {
                          if (opt === "All") {
                            return items.length;
                          }
                          return items.filter((i) => (i.assetType || "Other") === opt).length;
                        }}
                    />

                    <div className="h-5 w-px bg-white/[0.09]" />

                    <ZantheaContextMenu
                        open={sortOpen}
                        onOpenChange={setSortOpen}
                        align="right"
                        width="w-40"
                        portal
                        trigger={
                          <button
                              onClick={() => setSortOpen((prev) => !prev)}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 font-ui text-xs transition-all duration-200 ${
                                  sortOpen
                                      ? "border-zinc-700 bg-zinc-900/80 text-zinc-100"
                                      : "border-transparent text-zinc-500 hover:bg-zinc-900/40 hover:text-zinc-300"
                              }`}
                              type="button"
                          >
                            <span>Sort</span>
                            <span className="font-medium text-zinc-400">
                      {SORT_LABELS[sortOption]}
                    </span>
                            <ChevronDown
                                className={`h-3 w-3 transition-transform duration-200 ${
                                    sortOpen ? "rotate-180" : "rotate-0"
                                }`}
                            />
                          </button>
                        }
                    >
                      {(Object.keys(SORT_LABELS) as SortOption[]).map((option, i) => (
                          <button
                              key={option}
                              onClick={() => handleSortSelect(option)}
                              className={`zanthea-context-item relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-ui transition-colors duration-150 ${
                                  sortOption === option
                                      ? "text-zinc-100"
                                      : "text-zinc-500 hover:text-zinc-200"
                              }`}
                              style={{
                                animation: `dropdownItemIn 180ms ease-out ${i * 25}ms both`,
                              }}
                          >
                            {sortOption === option && (
                                <span className="zanthea-context-item-active absolute inset-0 rounded-lg bg-gradient-to-r from-[#AB8A5D]/15 to-transparent" />
                            )}
                            <span className="relative">{SORT_LABELS[option]}</span>
                          </button>
                      ))}
                    </ZantheaContextMenu>

                    <div className="h-5 w-px bg-white/[0.09]" />

                    <ViewModeToggle value={viewMode} onChange={handleViewModeChange} />
                  </div>
                }
                bottom={<Divider />}
            />
          }
      >
        {error ? (
            <CenteredState>
              <div className="text-center">
                <p className="font-ui text-lg font-semibold text-rose-400">
                  Failed to load watchlist
                </p>
                <p className="mt-2 text-sm text-zinc-500">{error}</p>
              </div>
            </CenteredState>
        ) : loading ? (
            <CenteredState>
              <LoadingState />
            </CenteredState>
        ) : items.length === 0 ? (
            <CenteredState>
              <div className="text-center">
                <p className="font-ui text-lg font-semibold text-zinc-400">
                  No watchlist items yet
                </p>
                <p className="mt-2 text-sm text-zinc-500">
                  Add assets to track them here.
                </p>
              </div>
            </CenteredState>
        ) : (
            <div className="flex flex-col min-h-0 w-full">
              <div className="relative z-10 min-h-0 flex-1 flex flex-col px-5 sm:px-7 pb-5 sm:pb-7 w-11/12 mx-auto">
                <WatchlistDeskNote items={scopedItems} filterKey={selectedType} />

                <AnimatePresence mode="wait">
                  {viewMode === "grid" ? (
                      <motion.div
                          key="grid"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                          className="flex flex-wrap justify-center gap-6"
                      >
                        {entries.map(({ item, originalIndex }) => (
                            <WatchlistCard
                                key={`${sortOption}-${selectedType}-${item.id}`}
                                item={item}
                                index={globalIndexMap.get(item.id) ?? 0}
                                isMoving={movingId === item.id}
                                isAnimating={animatingId === item.id}
                                animDirection={animDirection}
                                 isDisabled={assetLoading}
                                 isLoading={loadingAssetKey === getAssetIdentityKey(item)}
                                 onOpen={() => {
                                  if (movingId) return;
                                  handleOpenItem(item);
                                }}
                                onRemove={() => onRemove(item.assetId)}
                                onMoveStart={(dir) => {
                                  if (originalIndex === 0 && dir === "left") return;
                                  if (originalIndex === items.length - 1 && dir === "right") return;
                                  setMovingId(item.id);
                                  setAnimatingId(item.id);
                                  setAnimDirection(dir);
                                  setTimeout(() => {
                                    handleMoveDone(
                                        item.id,
                                        originalIndex,
                                        dir === "left" ? originalIndex - 1 : originalIndex + 1
                                    );
                                  }, 500);
                                }}
                            />
                        ))}
                      </motion.div>
                  ) : (
                      <motion.div
                          key="list"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                          className="relative mt-5 grid max-h-full grid-rows-[auto_minmax(0,1fr)] min-h-0 w-full rounded-xl border border-zinc-800/40 bg-zinc-900/20 overflow-hidden transition-colors duration-200 hover:bg-zinc-900/30"
                      >
                        <WatchlistListHeader />
                        <div className="min-h-0 overflow-y-auto overflow-x-hidden">
                          <AnimatePresence mode="wait">
                            <motion.div
                                key={`${selectedType}-${sortOption}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            >
                              {entries.map(({ item }) => (
                                  <WatchlistListItem
                                      key={item.id}
                                      item={item}
                                      onOpen={() => handleOpenItem(item)}
                                      onRemove={() => onRemove(item.assetId)}
                                       isLoading={loadingAssetKey === getAssetIdentityKey(item)}
                                       isDisabled={assetLoading}
                                       marketCapShare={
                                         maxMarketCap > 0 ? (item.marketCap ?? 0) / maxMarketCap : 0
                                       }
                                  />
                              ))}
                            </motion.div>
                          </AnimatePresence>
                        </div>
                      </motion.div>
                  )}
                </AnimatePresence>
                <div aria-hidden="true" className="h-20 shrink-0" />
              </div>
            </div>
        )}
      </PageShell>
  );
}