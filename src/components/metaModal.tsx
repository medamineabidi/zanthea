import { useEffect, useRef, useState } from "react";
import { Heart, X, TrendingUp, TrendingDown, Building2, Sparkles } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { getAssetDetails, candlesToChartPoints, handleMarketDataError } from "@/lib/assetService";
import { timeRanges, getTimeRanges, getInitialRange, type TimeRange, type AssetDetails, type ChartPoint, type CurrencyCode, type MoneyUnit } from "@/types";
import { AssetLogo } from "./AssetLogo";
import { LoadingState } from "@/components/shared/LoadingState";
import { ZantheaModal, type ZantheaModalRef } from "./ZantheaModal";
import Scroll from "@/components/Scroll";
import { formatAssetIdentity, getAssetIdentityKey, formatExchangeName } from "@/lib/utils";
import { formatPercent, formatMarketMoney, formatNumber, formatVolume } from "@/lib/format";
import { normalizeError } from "@/lib/appError";
import type { AssetRef } from "@/types";

/** The range the parent uses for the initial history fetch when opening the modal. */
const INITIAL_RANGE: TimeRange = "1D";

interface MetaModalProps {
    item: AssetDetails | null;
    historicalSeries: ChartPoint[] | null;
    isLoadingSeries: boolean;
    isOpen: boolean;
    onClose: () => void;
    isWatchlisted: boolean;
    onAddToWatchlist: () => Promise<void>;
    onRemoveFromWatchlist: () => Promise<void>;
    onRefreshWatchlist: () => Promise<void>;
    showNotification: (type: "success" | "error" | "info", message: string) => void;
}

const CustomTooltip = ({ active, payload, currency, unit }: any) => {
    if (active && payload && payload[0]) {
        const data = payload[0].payload;
        return (
            <div className="rounded-lg border border-zinc-600 bg-zinc-900/95 px-3 py-2">
                <p className="font-data text-xs font-semibold text-zinc-100">{data.date}</p>
                <p className="mt-1 font-data text-xs text-zinc-400">{formatMarketMoney(data.value, currency ?? null, unit ?? "Standard")}</p>
            </div>
        );
    }
    return null;
};

function StatCard({ label, value, valueClass = "text-zinc-100", accentClass }: {
    label: string;
    value: React.ReactNode;
    valueClass?: string;
    accentClass?: string;
}) {
    return (
        <div className={`space-y-1 rounded-lg bg-zinc-900/30 px-2 py-1.5 transition-colors hover:bg-zinc-900/50 ${accentClass ?? ''}`} style={{ userSelect: "text" }}>
            <div className="font-ui text-[10px] font-medium uppercase tracking-wide text-zinc-500">{label}</div>
            <div className={`font-data text-[15px] font-semibold ${valueClass}`}>{value}</div>
        </div>
    );
}

function SectionHeader({ icon: Icon, title }: { icon: any, title: string }) {
    return (
        <div className="flex items-center gap-2 mb-1.5">
            <Icon className="h-3 w-3 text-zinc-400" />
            <h3 className="font-ui text-[11px] font-semibold uppercase tracking-wider text-zinc-300">{title}</h3>
        </div>
    );
}

function metricGridCols(count: number): string {
    if (count <= 1) return "grid-cols-1";
    if (count === 2) return "grid-cols-2";
    if (count === 3) return "grid-cols-3";
    if (count === 4) return "grid-cols-4";
    if (count === 5) return "grid-cols-5";
    if (count === 6) return "grid-cols-3";
    if (count === 7) return "grid-cols-4";
    if (count === 8) return "grid-cols-4";
    if (count === 9) return "grid-cols-3";
    return "grid-cols-4";
}

function AssetHeader({ item, isWatchlisted, onAddToWatchlist, onRemoveFromWatchlist, onRefreshWatchlist, showNotification }: { item: AssetDetails; isWatchlisted: boolean; onAddToWatchlist: () => Promise<void>; onRemoveFromWatchlist: () => Promise<void>; onRefreshWatchlist: () => Promise<void>; showNotification: (type: "success" | "error" | "info", message: string) => void }) {
    const [optimisticIsWatchlisted, setOptimisticIsWatchlisted] = useState(false);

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
                    ? `${item.asset.ticker} added to Watchlist`
                    : `${item.asset.ticker} removed from Watchlist`,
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

    const dayChange = item.quote?.change_percent != null && item.quote?.price != null
        ? item.quote.price * item.quote.change_percent / 100
        : null;
    const dayChangePercent = item.quote?.change_percent;
    const dayChangeColor = (dayChange ?? 0) >= 0 ? "text-emerald-500" : "text-rose-500";
    const DayChangeIcon = (dayChange ?? 0) >= 0 ? TrendingUp : TrendingDown;

    const identity = formatAssetIdentity({
        ticker: item.asset.ticker,
        name: item.asset.name,
        asset_type: item.asset.asset_type,
        type: item.asset.asset_type,
        exchange: item.asset.exchange,
    });

    const exchangeLine = item.asset.exchange
        ? `${item.asset.ticker} · ${formatExchangeName(item.asset.exchange)}`
        : item.asset.ticker;

    return (
        <div className="flex items-center justify-between border-b border-zinc-800/50 pb-4 px-2">
            <div className="flex items-center gap-3">
                <AssetLogo asset={{ ticker: item.asset.ticker, name: item.asset.name, asset_type: item.asset.asset_type, logo_url: item.asset.logo_url } as AssetRef} size={40} />
                <div>
                    <div className="flex items-center gap-2">
                        <div className="font-display text-2xl font-semibold text-zinc-50 leading-none tracking-wide">{identity.primary}</div>
                        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-mono ${
                            item.asset.asset_type === "Crypto" ? "border-amber-500/30 bg-amber-500/10 text-amber-300" :
                                item.asset.asset_type === "Stock" ? "border-blue-500/30 bg-blue-500/10 text-blue-300" :
                                    item.asset.asset_type === "ETF" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" :
                                        item.asset.asset_type === "Commodity" ? "border-purple-500/30 bg-purple-500/10 text-purple-300" :
                                            "border-zinc-500/30 bg-zinc-500/10 text-zinc-300"
                        }`}>
                            {identity.assetType}
                        </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-1 leading-none tracking-tight">
                        {exchangeLine}
                    </div>
                </div>
                <button
                    onClick={(e) => { e.stopPropagation(); handleWatchlistToggle(); }}
                    className="translate-x-14 rounded-full p-1 transition-colors duration-150 hover:bg-white/10"
                    title={optimisticIsWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
                    aria-label={optimisticIsWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
                >
                    <Heart
                        className="h-4 w-4"
                        fill={optimisticIsWatchlisted ? "white" : "transparent"}
                        stroke="white"
                        style={{ transition: "fill 150ms ease" }}
                    />
                </button>
            </div>
            <div className="text-right pt-0.5">
                <div className="font-data text-4xl font-semibold text-zinc-50 leading-none tracking-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.08)]">
                    {formatMarketMoney(item.quote?.price ?? item.current_price, item.currency, item.unit ?? "Standard")}
                </div>
                <div className={`flex items-center justify-end gap-1 mt-1.5 ${dayChangeColor}`}>
                    <DayChangeIcon className="h-3.5 w-3.5" />
                    <span className="font-data text-xs font-semibold leading-none">
                    {dayChange != null && dayChangePercent != null
                        ? `${formatMarketMoney(dayChange, item.currency, item.unit, { sign: "always" })} ${formatPercent(dayChangePercent, { sign: "always" })}` 
                        : "N/A"}
                </span>
                </div>
            </div>
        </div>
    )
}

function formatMarketCap(value: number | null | undefined, currency: CurrencyCode | null, unit: MoneyUnit): string | null {
    if (value == null || value <= 0) return null;
    return formatMarketMoney(value, currency, unit, { compact: true });
}

function MarketSnapshotSection({ item }: { item: AssetDetails }) {
    const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
    const isCrypto = item.asset.asset_type === "Crypto";

    let snapshotMetrics: { label: string; value: React.ReactNode; valueClass?: string; accentClass?: string }[] = [];

    if (isStockOrEtf) {
        snapshotMetrics = [
            {
                label: "Market Cap",
                value: formatMarketCap(item.market_cap, item.market_cap_currency ?? item.currency, item.unit),
                valueClass: item.market_cap != null && item.market_cap > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.market_cap != null && item.market_cap > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "Volume",
                value: item.volume != null && item.volume > 0
                    ? formatVolume(item.volume, item.volume_currency, item.unit, { compact: true })
                    : null,
                valueClass: item.volume != null && item.volume > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.volume != null && item.volume > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "52-Week High",
                value: item.week_52_high != null
                    ? formatMarketMoney(item.week_52_high, item.currency, item.unit)
                    : null,
                valueClass: item.week_52_high != null && item.week_52_high > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.week_52_high != null && item.week_52_high > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "52-Week Low",
                value: item.week_52_low != null
                    ? formatMarketMoney(item.week_52_low, item.currency, item.unit)
                    : null,
                valueClass: item.week_52_low != null && item.week_52_low > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.week_52_low != null && item.week_52_low > 0 ? "border-l-2 border-emerald-500/40" : undefined
            }
        ];
    } else if (isCrypto) {
        snapshotMetrics = [
            {
                label: "Market Cap Rank",
                value: item.market_rank != null ? `#${item.market_rank}` : null
            },
            {
                label: "Market Cap",
                value: formatMarketCap(item.market_cap, item.market_cap_currency ?? item.currency, item.unit),
                valueClass: "text-emerald-500",
                accentClass: "border-l-2 border-emerald-500/40"
            },
            {
                label: "Fully Diluted Valuation (FDV)",
                value: (() => {
                    const val = item.fully_diluted_valuation ?? item.fdv;
                    return formatMarketCap(val, item.market_cap_currency ?? item.currency, item.unit);
                })(),
                valueClass: "text-emerald-500",
                accentClass: "border-l-2 border-emerald-500/40"
            },
            {
                label: "Volume",
                value: item.volume != null && item.volume > 0
                    ? formatVolume(item.volume, item.volume_currency, item.unit, { compact: true })
                    : null,
                valueClass: item.volume != null && item.volume > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.volume != null && item.volume > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "Circulating Supply",
                value: item.circulating_supply != null && item.circulating_supply > 0
                    ? formatNumber(item.circulating_supply)
                    : null
            }
        ];
    } else {
        snapshotMetrics = [
            {
                label: "Market Cap",
                value: formatMarketCap(item.market_cap, item.market_cap_currency ?? item.currency, item.unit),
                valueClass: item.market_cap != null && item.market_cap > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.market_cap != null && item.market_cap > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "Volume",
                value: item.volume != null && item.volume > 0
                    ? formatVolume(item.volume, item.volume_currency, item.unit, { compact: true })
                    : null,
                valueClass: item.volume != null && item.volume > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.volume != null && item.volume > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "52-Week High",
                value: item.week_52_high != null
                    ? formatMarketMoney(item.week_52_high, item.currency, item.unit)
                    : null,
                valueClass: item.week_52_high != null && item.week_52_high > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.week_52_high != null && item.week_52_high > 0 ? "border-l-2 border-emerald-500/40" : undefined
            },
            {
                label: "52-Week Low",
                value: item.week_52_low != null
                    ? formatMarketMoney(item.week_52_low, item.currency, item.unit)
                    : null,
                valueClass: item.week_52_low != null && item.week_52_low > 0 ? "text-emerald-500" : "text-zinc-500",
                accentClass: item.week_52_low != null && item.week_52_low > 0 ? "border-l-2 border-emerald-500/40" : undefined
            }
        ];
    }

    console.log("[META METRICS]", snapshotMetrics);

    const activeMetrics = snapshotMetrics.filter(m => m.value !== null && m.value !== "");

    if (activeMetrics.length === 0) {
        return null;
    }

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={TrendingUp} title="Market Snapshot" />
            <div className={`grid ${metricGridCols(activeMetrics.length)} gap-1.5`}>
                {activeMetrics.map((m) => (
                    <StatCard
                        key={m.label}
                        label={m.label}
                        value={m.value}
                        valueClass={m.valueClass}
                        accentClass={m.accentClass}
                    />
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
                ? formatMarketMoney(latestCandle.open, item.currency, item.unit)
                : null,
        },
        {
            label: "Previous Close",
            value: item.previous_close != null
                ? formatMarketMoney(item.previous_close, item.currency, item.unit)
                : null,
        },
        {
            label: "Day High",
            value: latestCandle?.high != null
                ? formatMarketMoney(latestCandle.high, item.currency, item.unit)
                : null,
        },
        {
            label: "Day Low",
            value: latestCandle?.low != null
                ? formatMarketMoney(latestCandle.low, item.currency, item.unit)
                : null,
        },
        ...(isCrypto ? [] : [{
            label: volumeLabel,
            value: item.volume != null && item.volume > 0
                ? formatVolume(item.volume, item.volume_currency, item.unit, { compact: true })
                : null,
        }]),
    ].filter(m => m.value != null);

    if (metrics.length === 0) return null;

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={TrendingUp} title="Trading Metrics" />
            <div className={`grid ${metricGridCols(metrics.length)} gap-1.5`}>
                {metrics.map((m) => (
                    <StatCard key={m.label} label={m.label} value={m.value} />
                ))}
            </div>
        </div>
    );
}

function FiftyTwoWeekRangeSection({ item }: { item: AssetDetails }) {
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

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={TrendingUp} title="52-Week Range" />
            <div className="space-y-2">
                <div className="relative h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-zinc-700 to-amber-500/60" style={{ width: `${position * 100}%` }} />
                    <div
                        className="absolute inset-y-0 w-1 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                        style={{ left: `calc(${position * 100}% - 2px)` }}
                    />
                </div>
                <div className="flex justify-between font-data text-xs text-zinc-400">
                    <span>{formatMarketMoney(low, item.currency, item.unit)}</span>
                    <span>{formatMarketMoney(high, item.currency, item.unit)}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded bg-zinc-900/50 px-2 py-1">
                        <div className="text-zinc-500 text-[10px] uppercase tracking-wide">Range %</div>
                        <div className="font-data text-zinc-200 font-normal">{formatPercent(pctOfRange, { decimals: 1 })}</div>
                    </div>
                    <div className="rounded bg-zinc-900/50 px-2 py-1">
                        <div className="text-zinc-500 text-[10px] uppercase tracking-wide">From 52W Low</div>
                        <div className={`font-data font-semibold ${fromLowClass}`}>{formatDelta(fromLow)}</div>
                    </div>
                    <div className="rounded bg-zinc-900/50 px-2 py-1">
                        <div className="text-zinc-500 text-[10px] uppercase tracking-wide">From 52W High</div>
                        <div className={`font-data font-semibold ${fromHighClass}`}>{formatDelta(fromHigh)}</div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function MarketInfoSection({ item }: { item: AssetDetails }) {
    const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";

    const fields = [
        { label: "Exchange", value: formatExchangeName(item.asset.exchange) || null },
        { label: "Currency", value: item.asset.currency || null },
        ...(isStockOrEtf ? [{ label: "Country", value: item.country || null }] : []),
    ].filter(f => f.value != null);

    if (fields.length === 0) return null;

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={Building2} title="Market Information" />
            <div className={`grid ${metricGridCols(fields.length)} gap-1.5`}>
                {fields.map((f) => (
                    <StatCard key={f.label} label={f.label} value={f.value} />
                ))}
            </div>
        </div>
    );
}

function FundInformationSection({ item }: { item: AssetDetails }) {
    if (item.asset.asset_type !== "ETF") return null;

    const fields = [
        { label: "Issuer", value: null },
        { label: "Benchmark", value: null },
        { label: "Expense Ratio", value: null },
        { label: "AUM", value: null },
        { label: "Inception Date", value: null },
        { label: "Distribution Frequency", value: null },
    ].filter(f => f.value != null);

    if (fields.length === 0) return null;

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={Sparkles} title="Fund Information" />
            <div className={`grid ${metricGridCols(fields.length)} gap-1.5`}>
                {fields.map((f) => (
                    <StatCard key={f.label} label={f.label} value={f.value} />
                ))}
            </div>
        </div>
    );
}

function FundamentalsSection({ item }: { item: AssetDetails }) {
    const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
    if (!isStockOrEtf) return null;

    const metrics = [
        {
            label: "P/E Ratio",
            value: item.pe_ratio != null ? formatNumber(item.pe_ratio, { decimals: 2 }) : null,
        },
        {
            label: "EPS",
            value: item.eps != null ? formatMarketMoney(item.eps, item.currency, item.unit, { decimals: 2 }) : null,
        },
        {
            label: "Beta",
            value: item.beta != null ? formatNumber(item.beta, { decimals: 3 }) : null,
        },
        {
            label: "Dividend Yield",
            value: item.dividend_yield != null
                ? formatPercent(item.dividend_yield, { decimals: 2 })
                : null,
        },
    ].filter(m => m.value != null);

    if (metrics.length === 0) return null;

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={TrendingUp} title="Fundamentals" />
            <div className={`grid ${metricGridCols(metrics.length)} gap-1.5`}>
                {metrics.map((m) => (
                    <StatCard key={m.label} label={m.label} value={m.value} />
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
                        <StatCard
                            key={period.label}
                            label={period.label}
                            value={displayValue}
                            valueClass={valueClass}
                            accentClass={value >= 0 ? "border-l-2 border-emerald-500/40" : "border-l-2 border-rose-500/40"}
                        />
                    );
                })}
            </div>
        </div>
    );
}

function AdditionalInfoSection({ item }: { item: AssetDetails }) {
    const isCrypto = item.asset.asset_type === "Crypto";

    const stockFields = [
        { label: "IPO Date", value: item.ipo_date },
        { label: "Shares Outstanding", value: item.shares_outstanding != null ? formatNumber(item.shares_outstanding) : null },
        { label: "Industry", value: item.industry },
    ].filter(f => f.value != null);

    const cryptoFields = [
        { label: "Total Supply", value: item.total_supply != null ? formatNumber(item.total_supply) : null },
        { label: "Max Supply", value: item.max_supply != null ? formatNumber(item.max_supply) : null },
        { label: "All-Time High", value: item.ath != null ? formatMarketMoney(item.ath, item.currency, item.unit) : null },
        { label: "All-Time Low", value: item.atl != null ? formatMarketMoney(item.atl, item.currency, item.unit) : null },
        { label: "Genesis Date", value: item.genesis_date ?? item.launch_date },
    ].filter(f => f.value != null && f.value !== "");

    const fields = isCrypto ? cryptoFields : stockFields;

    if (fields.length === 0) return null;

    const [isExpanded, setIsExpanded] = useState(false);

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="flex items-center gap-2 w-full text-left mb-2 hover:text-zinc-200 transition-colors"
            >
                <Building2 className="h-3.5 w-3.5 text-zinc-500" />
                <h3 className="font-ui text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Additional Information</h3>
                <span className={`ml-auto text-zinc-500 text-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${isExpanded ? 'rotate-90' : 'rotate-0'}`}>▶</span>
            </button>
            <div
                style={{ gridTemplateRows: isExpanded ? '1fr' : '0fr' }}
                className={`grid ${metricGridCols(fields.length)} gap-1.5 overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${isExpanded ? 'opacity-100' : 'opacity-0'}`}
            >
                {fields.map((field) => (
                    <div key={field.label} className="min-h-0">
                        <StatCard label={field.label} value={field.value} />
                    </div>
                ))}
            </div>
        </div>
    );
}

function CryptoFundamentalsSection({ item }: { item: AssetDetails }) {
    if (item.asset.asset_type !== "Crypto") return null;

    const categories = item.categories ?? [];
    const primaryCategory = categories.length > 0 ? categories[0] : null;
    const hashingAlgo = item.hashing_algorithm?.trim() || null;
    const totalSupply = item.total_supply;
    const circulatingSupply = item.circulating_supply;
    let supplyLiquidity: string | null = null;
    if (totalSupply != null && totalSupply > 0 && circulatingSupply != null && circulatingSupply > 0) {
        supplyLiquidity = formatPercent(((circulatingSupply / totalSupply) * 100), { decimals: 1 });
    }

    const fields = [
        { label: "Asset Category", value: primaryCategory },
        { label: "Network Mechanism", value: hashingAlgo },
        { label: "Supply Liquidity %", value: supplyLiquidity },
    ].filter(f => f.value != null && f.value !== "");

    if (fields.length === 0) return null;

    return (
        <div className="rounded-xl bg-zinc-900/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] p-2">
            <SectionHeader icon={Sparkles} title="Fundamentals" />
            <div className={`grid ${metricGridCols(fields.length)} gap-1.5`}>
                {fields.map((field) => (
                    <StatCard key={field.label} label={field.label} value={field.value} />
                ))}
            </div>
        </div>
    );
}

function AIInsightSection({ item }: { item: AssetDetails }) {
    return (
        <div className="rounded-xl bg-gradient-to-br from-zinc-900/30 to-zinc-800/20 border border-violet-500/10 p-2">
            <SectionHeader icon={Sparkles} title="AI Insight" />
            <div className="bg-[#050505]/50 rounded-lg p-2 border border-zinc-800/50">
                <p className="text-[10px] text-zinc-400 italic">
                    AI-generated analysis coming soon. This section will provide intelligent insights on {item.asset.ticker}.
                </p>
            </div>
        </div>
    );
}

export function MetaModal({ item, historicalSeries, isLoadingSeries, isOpen, onClose, isWatchlisted, onAddToWatchlist, onRemoveFromWatchlist, onRefreshWatchlist, showNotification }: MetaModalProps) {

    useEffect(() => {
        return () => {
        };
    }, []);

    console.log("[META-RECEIVED]", JSON.stringify({
        ticker: item?.asset.ticker,
        asset_type: item?.asset.asset_type,
        current_price: item?.quote?.price,
        day_change: item?.quote?.change_percent != null && item?.quote?.price != null ? item.quote.price * item.quote.change_percent / 100 : null,
        day_change_percent: item?.quote?.change_percent,
        market_cap: item?.quote?.market_cap,
        volume: item?.quote?.volume,
        week_52_high: item?.week_52_high,
        week_52_low: item?.week_52_low,
        ath: item?.ath,
        atl: item?.atl,
        beta: item?.beta,
        pe_ratio: item?.pe_ratio,
        historyLength: historicalSeries?.length ?? 0,
    }, null, 2));
    const availableRanges = item ? getTimeRanges(item.asset.asset_type) : timeRanges;
    const initialRange = item ? getInitialRange(item.asset.asset_type) : INITIAL_RANGE;
    const [selectedRange, setSelectedRange] = useState<TimeRange>(initialRange);
    const initialRangeRef = useRef(initialRange);
    initialRangeRef.current = initialRange;

    console.log(
        "[MODAL RENDER]",
        {
            ticker: item?.asset.ticker,
            historyLength: historicalSeries?.length ?? 0,
            selectedRange,
            initialRange: initialRange,
        }
    );

    // Log when historicalSeries changes (parent-provided data arriving)
    useEffect(() => {
    }, [historicalSeries]);

    // [diag] log timeframe state changes
    const handleRangeChange = (range: TimeRange) => {
        console.log(`[timeframe] change ticker=${item?.ticker} from=${selectedRange} to=${range}`);
        setSelectedRange(range);
    };

    // The parent fetches the initial (INITIAL_RANGE) series and passes it via
    // `historicalSeries`. Once the user changes the range, MetaModal takes over
    // fetching so each range change triggers exactly one new request. `series`
    // holds the currently-displayed points; `rangeLoading` tracks range refetches.
    const [rangeSeries, setRangeSeries] = useState<ChartPoint[] | null>(null);
    const [rangeLoading, setRangeLoading] = useState(false);
    const pastClipRef = useRef<SVGRectElement>(null);
    const futureClipRef = useRef<SVGRectElement>(null);
    const rafRef = useRef<number | null>(null);

    // Reset the range (and any range-fetched data) whenever a different asset is
    // opened, so a freshly opened modal always starts from the parent-provided
    // INITIAL_RANGE series. Keyed on the asset identity, not on every render.
    const assetKey = item ? getAssetIdentityKey(item.asset) : null;
    const prevAssetKeyRef = useRef<string | null>(null);
    useEffect(() => {
        if (assetKey !== prevAssetKeyRef.current) {
            prevAssetKeyRef.current = assetKey;
            setSelectedRange(initialRangeRef.current);
            setRangeSeries(null);
            setRangeLoading(false);
        }
    }, [assetKey, item]);

    // Fetch a new series when the user selects a range other than the initial one.
    // Runs exactly once per (asset, range) change. Skips INITIAL_RANGE because the
    // parent already provided that data via `historicalSeries`.
    useEffect(() => {
        if (!isOpen || !item) {
            return;
        }
        if (selectedRange === initialRangeRef.current) {
            setRangeSeries(null);
            return;
        }
        let cancelled = false;
        setRangeLoading(true);
        getAssetDetails(item.asset.ticker, item.asset.id, selectedRange, item.provider, item.providerId || item.provider_id, item.asset_type, item.asset.name)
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
    }, [item, selectedRange, isOpen]);

    const modalRef = useRef<ZantheaModalRef>(null);

    if (!item) return null;

    // For INITIAL_RANGE use the parent-provided series; for any other range use
    // the series MetaModal fetched for that range. Fall back to rangeSeries when
    // the parent-provided series is empty so the modal can self-recover if the
    // watchlist click handler or cache miss produced no data.
    console.log("[AUDIT] historicalSeries", {
        ticker: item?.asset?.ticker,
        length: historicalSeries?.length,
        selectedRange,
        rangeSeriesLength: rangeSeries?.length,
    });
    const activeSeries =
        selectedRange === initialRangeRef.current
            ? historicalSeries && historicalSeries.length > 0
                ? historicalSeries
                : rangeSeries
            : rangeSeries;
    const loading = selectedRange === initialRangeRef.current ? isLoadingSeries : rangeLoading;

    // The backend now returns distinct ISO timestamps per point (e.g. hourly
    // "2026-07-16T13:01" points for 1D, daily "2026-06-17" points for 1M+). We
    // plot on a numeric XAxis keyed on the parsed epoch milliseconds so Recharts
    // gets a real numeric domain (string timestamps would produce an invalid
    // domain). Each point already has a unique timestamp, so no collapse occurs.
    const series = activeSeries || [];

    const parsedSeries = series.map((p) => {
        let parsed = Date.parse(p.date);
        if (Number.isNaN(parsed) && p.date.includes("T")) {
            parsed = Date.parse(`${p.date}:00`);
        }
        return { ...p, t: parsed };
    });

    const chartData = parsedSeries.filter((p) => Number.isFinite(p.t));

    const formatXTick = (t: number) => {
        const d = new Date(t);
        if (selectedRange === "1D" || selectedRange === "1W") {
            return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        }
        return d.toLocaleDateString([], { month: "short", day: "numeric" });
    };

    return (
        <ZantheaModal
            ref={modalRef}
            isOpen={isOpen}
            onClose={onClose}
            className="w-[1280px] max-w-[90vw]"
            style={{ userSelect: "text" }}
        >
            <div className="flex items-center justify-between gap-4 border-b border-zinc-800/80 bg-[#050505] px-5 py-3 rounded-t-2xl">
                <div className="flex items-center gap-3">
                    <div className="h-6 w-[3px] rounded-sm bg-amber-500/80" />
                    <div className="flex flex-col gap-[3px]">
                        <div className="flex items-center gap-2">
                            <h2 className="font-ui text-base font-semibold uppercase tracking-superwide text-zinc-50">
                                Core Metrics
                            </h2>
                            <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 py-[3px] pl-1.5 pr-2">
                                    <span className="relative flex h-[5px] w-[5px]">
                                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                        <span className="relative h-[5px] w-[5px] rounded-full bg-emerald-400" />
                                    </span>
                                    <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
                                        Live
                                    </span>
                                </span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex gap-4">
                        {availableRanges.map((range) => (
                            <button
                                key={range}
                                onClick={(e) => { e.stopPropagation(); handleRangeChange(range); }}
                                className={`border-b-2 pb-1 text-[11px] transition-colors ${
                                    selectedRange === range
                                        ? "border-amber-500/80 font-semibold text-zinc-100"
                                        : "border-transparent font-medium text-zinc-500 hover:text-zinc-300"
                                }`}
                            >
                                {range}
                            </button>
                        ))}
                    </div>

                    <div className="h-[18px] w-px bg-zinc-800" />

                    <button
                        onClick={(e) => { e.stopPropagation(); modalRef.current?.close(); }}
                        className="text-zinc-500 transition-colors hover:text-zinc-100"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>

            <Scroll className="max-h-[88vh] space-y-1.5 p-2.5">
                <AssetHeader
                    item={item}
                    isWatchlisted={isWatchlisted}
                    onAddToWatchlist={onAddToWatchlist}
                    onRemoveFromWatchlist={onRemoveFromWatchlist}
                    onRefreshWatchlist={onRefreshWatchlist}
                    showNotification={showNotification}
                />

                <div className="space-y-1.5">
                    <div className="h-[410px] w-full">
                        {loading ? (
                            <LoadingState />
                        ) : chartData.length === 0 ? (
                            null
                        ) : (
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
                                        <linearGradient id={`wm-${item.asset.ticker}`} x1="0" y1="0" x2="0" y2="1">
                                            {/* Top Stop: Bumped up to 0.45 opacity so the top is highly saturated and deep */}
                                            <stop
                                                offset="0%"
                                                stopColor={(chartData?.[chartData.length - 1]?.value ?? 0) >= (chartData?.[0]?.value ?? 0) ? "#22c55e" : "#ef4444"}
                                                stopOpacity={0.45}
                                            />
                                            {/* Bottom Stop: Kept at 100% to fill the whole area, but bumped opacity to 0.12 so it stays noticeably colorful at the bottom */}
                                            <stop
                                                offset="100%"
                                                stopColor={(chartData?.[chartData.length - 1]?.value ?? 0) >= (chartData?.[0]?.value ?? 0) ? "#22c55e" : "#ef4444"}
                                                stopOpacity={0}
                                            />
                                        </linearGradient>
                                        <clipPath id={`past-clip-${item.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")}`}>
                                            <rect
                                                ref={pastClipRef}
                                                x={0}
                                                y={0}
                                                width={5000}
                                                height={2000}
                                            />
                                        </clipPath>
                                        <clipPath id={`future-clip-${item.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")}`}>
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
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: "#71717a", fontSize: 12 }} domain={["auto", "auto"]} />
                                    <Tooltip content={<CustomTooltip currency={item.currency} unit={item.unit} />} cursor={{ stroke: "#52525b", strokeWidth: 1 }} />
                                    {/* Past layer: full accent color, clipped to left of cursor */}
                                    <Area
                                        type="linear"
                                        dataKey="value"
                                        stroke={(chartData?.[chartData.length - 1]?.value ?? 0) >= (chartData?.[0]?.value ?? 0) ? "#22c55e" : "#ef4444"}
                                        fill={`url(#wm-${item.asset.ticker})`}
                                        strokeWidth={2}
                                        dot={false}
                                        activeDot={{ r: 3, fill: "#ffffff", stroke: (chartData?.[chartData.length - 1]?.value ?? 0) >= (chartData?.[0]?.value ?? 0) ? "#22c55e" : "#ef4444", strokeWidth: 1 }}
                                        isAnimationActive
                                        animationDuration={700}
                                        animationEasing="ease-out"
                                        clipPath={`url(#past-clip-${item.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")})`}
                                    />
                                    {/* Future layer: neutral dark gray, clipped to right of cursor */}
                                    <Area
                                        type="linear"
                                        dataKey="value"
                                        stroke="rgba(120, 120, 120, 0.25)"
                                        fill="rgba(80, 80, 80, 0.08)"
                                        strokeWidth={1.5}
                                        dot={false}
                                        isAnimationActive={false}
                                        animationDuration={0}
                                        clipPath={`url(#future-clip-${item.asset.ticker.replace(/[^a-zA-Z0-9]/g, "")})`}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>

                        )}
                    </div>
                </div>

                <MarketSnapshotSection item={item} />
                <TradingMetricsSection item={item} />
                <FiftyTwoWeekRangeSection item={item} />
                <MarketInfoSection item={item} />
                <CryptoFundamentalsSection item={item} />
                <FundamentalsSection item={item} />
                <FundInformationSection item={item} />
                <PerformanceSection item={item} />
                <AIInsightSection item={item} />
                <AdditionalInfoSection item={item} />
            </Scroll>
        </ZantheaModal>
    );
}
