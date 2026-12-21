import { useState, useEffect, useMemo } from "react";
import { Bookmark, TrendingUp, ArrowUpRight, Minus, ArrowDownRight, TrendingDown } from "lucide-react";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import { getAssetDetails, candlesToChartPoints, CHART_CACHE } from "@/lib/assetService";
import { getInitialRange } from "@/types";
import type { ChartPoint, TimeRange, WatchlistItem, AssetRef } from "@/types";
import { formatMarketMoney, formatAdaptiveMarketPrice } from "@/lib/format";
import { PercentageChangeBadge } from "./shared/PercentageChangeBadge";
import { AssetLogo } from "./AssetLogo";
import { ZantheaTooltip } from "./shared/ZantheaTooltip";

type Standing = "top" | "worst" | null;

function useCachedHistory(item: WatchlistItem, range: TimeRange): ChartPoint[] | null {
    const provider = item.provider || item.provider_id || "";
    const providerId = item.providerId || item.provider_id || "";
    const assetType = item.assetType || "";
    const cacheKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;

    const [history, setHistory] = useState<ChartPoint[] | null>(() => {
        if (CHART_CACHE.has(cacheKey)) {
            const cached = CHART_CACHE.get(cacheKey)!;
            return cached;
        }
        return null;
    });

    useEffect(() => {
        let cancelled = false;
        if (CHART_CACHE.has(cacheKey)) {
            const cached = CHART_CACHE.get(cacheKey)!;
            setHistory(cached);
            return;
        }
        getAssetDetails(item.ticker, item.assetId, range, item.provider || "", item.providerId || item.provider_id || "", item.assetType)
            .then((details) => {
                if (cancelled) return;
                const points = details ? candlesToChartPoints(details.candles) : [];
                if (points.length > 0) {
                    CHART_CACHE.set(cacheKey, points);
                }
                setHistory(points);
            }).catch((error) => {
            if (cancelled) return;
            console.error("[HISTORY FETCH FAILED]", item.ticker, error);
            setHistory([]);
        });
        return () => {
            cancelled = true;
        };
    }, [item]);

    return history;
}

const TREND_ICONS: Record<string, React.ElementType> = {
    Surging: TrendingUp,
    Rising: ArrowUpRight,
    Stabilizing: Minus,
    Dipping: ArrowDownRight,
    Falling: TrendingDown,
};

function getTrendStyles(trend: string): string {
    switch (trend) {
        case "Surging":
            return "border border-emerald-500/35 bg-emerald-500/[0.14] text-emerald-300 shadow-[0_0_12px_-2px_rgba(16,185,129,0.4)]";
        case "Rising":
            return "border border-emerald-500/[0.18] bg-emerald-500/[0.07] text-emerald-400";
        case "Dipping":
            return "border border-rose-500/[0.18] bg-rose-500/[0.07] text-rose-400";
        case "Falling":
            return "border border-rose-500/35 bg-rose-500/[0.14] text-rose-300 shadow-[0_0_12px_-2px_rgba(244,63,94,0.4)]";
        default:
            return "border border-white/10 bg-white/[0.04] text-zinc-400";
    }
}

function TrendPill({ trend }: { trend: string }) {
    const Icon = TREND_ICONS[trend];
    return (
        <span className={`inline-flex h-6 items-center justify-center gap-1.5 rounded-full px-2.5 text-[10px] font-medium ${getTrendStyles(trend)}`}>
            {Icon ? <Icon className="h-3 w-3" strokeWidth={1.8} /> : null}
            {trend}
        </span>
    );
}

function PreviewChart({ item }: { item: WatchlistItem }) {
    const range = getInitialRange(item.assetType);
    const history = useCachedHistory(item, range);

    const accent = item.accentColor || "#AB8A5D";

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

    const gradientId = `wc-fill-${item.ticker.replace(/[^a-zA-Z0-9]/g, "")}`;

    return (
        <div className="watchlist-sparkline h-full w-full" style={{ pointerEvents: "none" }}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                    data={chartData}
                    margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
                >
                    <defs>
                        <linearGradient
                            id={gradientId}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                        >
                            <stop
                                offset="0%"
                                stopColor={accent}
                                stopOpacity={0.28}
                            />
                            <stop
                                offset="100%"
                                stopColor={accent}
                                stopOpacity={0}
                            />
                        </linearGradient>
                    </defs>

                    <Area
                        type="monotone"
                        dataKey="y"
                        stroke={accent}
                        strokeWidth={1.75}
                        fill={`url(#${gradientId})`}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        isAnimationActive
                        animationDuration={750}
                        animationEasing="ease-out"
                        dot={false}
                        activeDot={false}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

export function WatchlistCard({
                                  item,
                                  onOpen,
                                  onRemove,
                                  onMoveStart,
                                  index,
                                  isMoving,
                                  isAnimating,
                                   animDirection,
                                   isLoading = false,
                                  isDisabled = false,
                              }: {
    item: WatchlistItem;
    onOpen: () => void;
    onRemove: () => void;
    onMoveStart: (dir: "left" | "right") => void;
    index: number;
    isMoving: boolean;
    isAnimating: boolean;
    animDirection: "left" | "right" | null;
    standing?: Standing;
    isLoading?: boolean;
    isDisabled?: boolean;
}) {
    const [removed, setRemoved] = useState(false);

    const handleRemove = () => {
        setRemoved(true);
        onRemove();
    };

    const accent = item.accentColor || "#AB8A5D";

    const hasChange = item.dayGain != null && item.dayGainPercent != null;
    const gainTone = item.dayGain != null && item.dayGain >= 0 ? "text-[#86b9a3]" : "text-[#c99292]";

    return (
        <div
            className="animate-[pageEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
            onClick={(e) => {
                e.stopPropagation();
            }}
            style={{ animationDelay: `${index * 75 + 150}ms` }}
        >
            <div
                role="button"
                tabIndex={0}
                onClick={isDisabled ? undefined : onOpen}
                className={`watchlist-card-container group relative flex h-[470px] w-[375px] flex-shrink-0 flex-col overflow-hidden rounded-[18px] border border-[#171717] bg-zinc-900/25 p-5 backdrop-blur-[28px] transition-all duration-300 ease-[cubic-bezier(.22,1,.36,1)] ${
                    isLoading
                        ? "opacity-70 transition-all duration-150"
                        : "hover:border-[#262626]"
                } ${
                    isAnimating
                        ? animDirection === "left"
                            ? "-translate-x-[120%] opacity-0"
                            : "translate-x-[120%] opacity-0"
                        : isMoving
                            ? "z-50 scale-[1.015] -translate-y-2 shadow-[0_32px_64px_rgba(0,0,0,.9)]"
                            : "hover:-translate-y-1"
                } ${
                    isDisabled && !isMoving && !isAnimating
                        ? "pointer-events-none"
                        : ""
                }`}
                style={{
                    '--accent': accent,
                } as React.CSSProperties}
            >
                <div className="watchlist-energy-wave" aria-hidden="true" />
                {isMoving && (
                    <div className="absolute inset-0 z-40 flex items-center justify-center rounded-[18px] bg-zinc-950/80 backdrop-blur-md">
                        <div className="flex items-center gap-3 rounded-xl border border-zinc-800/50 bg-zinc-900/90 p-3 shadow-2xl">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (index === 0) return;
                                    onMoveStart("left");
                                }}
                                className="rounded-sm border-2 border-zinc-800 bg-zinc-900 p-3 text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M12.707 14.293a1 1 0 01-1.414 1.414L9.172 13H16a1 1 0 110 2H9.172l3.121 3.121a1 1 0 01-1.414 1.414L5.05 13l6.657-6.657a1 1 0 011.414 0 010 1.414L12.707 14.293z" />
                                </svg>
                            </button>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onMoveStart("right");
                                }}
                                className="rounded-sm border-2 border-zinc-800 bg-zinc-900 p-3 text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M7.293 5.707a1 1 0 011.414-1.414L13.828 9H4a1 1 0 110-2h9.828l-3.121-3.121a1 1 0 011.414 0 1 1 0 010 1.414L16.95 9l-6.657 6.657a1 1 0 011.414 0 1 1 0 010 1.414L7.293 14.293z" />
                                </svg>
                            </button>
                        </div>
                    </div>
                )}

                {/* Header section */}
                <div className="relative mb-1 flex items-start justify-between">
                    <div className="flex items-center gap-3">
                        <AssetLogo asset={{ ticker: item.ticker, name: item.fullName, asset_type: item.assetType, logo_url: item.logo_url } as AssetRef} size={32} />
                        <div className="flex flex-col justify-center gap-0.5">
                            {/* Ticker element */}
                            <div
                                className="text-[15px] font-extrabold uppercase tracking-tight text-zinc-50 leading-tight"
                                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                            >
                                {item.ticker}
                            </div>

                            {/* Asset Name element */}
                            <div
                                className="text-xs font-medium text-zinc-400 leading-none"
                                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                            >
                                {item.fullName}
                            </div>
                        </div>
                    </div>

                    <ZantheaTooltip content="Remove from Watchlist">
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleRemove();
                            }}
                            className="p-1 transition-colors duration-150"
                            aria-label="Remove from Watchlist"
                            type="button"
                        >
                            <Bookmark
                                className={`h-5 w-5 transition-all duration-150 ${
                                    removed
                                        ? "text-zinc-600 hover:text-zinc-500"
                                        : "fill-[#8CA597] text-[#8CA597] hover:text-[#9BB3A5]"
                                }`}
                            />
                        </button>
                    </ZantheaTooltip>
                </div>

                <div className="mt-3 flex flex-1 flex-col gap-3">
                    {/* Price + day's change */}
                    <div className="flex flex-col gap-2 px-1">
                        <span className="font-data text-xl font-semibold tracking-tight text-zinc-50">
                            {formatAdaptiveMarketPrice(item.currentPrice, item.currency, item.unit)}
                        </span>
                        <div className="flex items-center gap-2 text-xs">
                            {hasChange ? (
                                <>
                                    <span className={`font-data font-semibold ${gainTone}`}>
                                        {formatMarketMoney(item.dayGain as number, item.currency, item.unit, { sign: "always" })}
                                    </span>
                                    <PercentageChangeBadge value={item.dayGainPercent as number} />
                                </>
                            ) : (
                                <span className="font-data text-zinc-500">N/A</span>
                            )}
                        </div>
                    </div>

                    {/* Sparkline (unchanged) */}
                    <div className="min-h-0 flex-1 px-3 pb-1">
                        <PreviewChart item={item} />
                    </div>

                    {/* Market cap: label left, value right */}
                    <div className="flex items-center justify-between border-t border-[#171717] pt-3 px-1 text-xs">
                        <div className="font-ui text-[11px] uppercase tracking-wider text-zinc-500">Market cap</div>
                        <div className="font-data font-normal text-zinc-100">
                            {item.marketCap != null && item.marketCap > 0 ? formatMarketMoney(item.marketCap, item.currency, item.unit, { compact: true }) : "N/A"}
                        </div>
                    </div>

                    {/* Trend pill (unchanged, original position) */}
                    {item.trend && (
                        <div className="mt-auto pt-3 flex justify-center">
                            <TrendPill trend={item.trend} />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}