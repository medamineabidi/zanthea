import { LoadingState } from "@/components/shared/LoadingState";
import { PercentageChangeBadge } from "@/components/shared/PercentageChangeBadge";
import { AssetLogo } from "@/components/AssetLogo";
import { getAssetIdentityKey } from "@/lib/utils";
import {
    formatAccountingMoney,
    formatAdaptiveMarketPrice,
    formatMarketMoney,
    formatPercent,
} from "@/lib/format";
import type { CurrencyCode, MoneyUnit, WatchlistItem } from "@/types";

const GOLD = "#D4AF37";
const POSITIVE = "#5cc794";
const NEGATIVE = "#dd6b62";
const NEUTRAL = "#71717a";

export type AssetType = "Crypto" | "Stock" | "ETF" | "Commodity";

export interface TopMover {
    assetType: AssetType;
    ticker: string;
    name: string;
    price: number | null;
    dayGainPercent: number;
    dayGainAmount: number;
    currency: CurrencyCode | null;
    unit: MoneyUnit | null;
}

export interface PortfolioStatus {
    label: string;
    direction: boolean | null;
}

interface DashboardSidebarProps {
    status: PortfolioStatus;
    portfolioValue: number;
    dailyPnl: number;
    dailyPercent: number | null;
    totalPnl: number;
    totalReturnPercent: number | null;
    /** Highest portfolio value ever recorded; null while unavailable. */
    allTimeHigh: number | null;
    watchlistItems: WatchlistItem[];
    movers: TopMover[];
    watchlistLoading: boolean;
    watchlistAvg: number | null;
    watchlistSummary: string | null;
    loadingAssetKey: string | null;
    assetLoading: boolean;
    onOpenAsset: (item: WatchlistItem) => void;
}

const colorFor = (n: number) => (n > 0 ? POSITIVE : n < 0 ? NEGATIVE : NEUTRAL);

const pillTone = (dir: boolean | null) =>
    dir === false
        ? "text-[#dd6b62] bg-[#dd6b62]/10 hover:bg-[#dd6b62]/20"
        : dir === true
            ? "text-[#5cc794] bg-[#5cc794]/10 hover:bg-[#5cc794]/20"
            : "text-[#a1a1aa] bg-white/[0.06] hover:bg-white/[0.12]";

const cardCls =
    "rounded-xl border border-zinc-800/40 bg-zinc-900/20 px-4 py-3.5 transition-colors duration-200 hover:bg-zinc-900/30";
const labelCls = "text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]";
const tileCls =
    "min-w-0 flex-1 rounded-lg bg-white/[0.02] px-2.5 py-2 transition-colors duration-150 hover:bg-white/[0.05]";

// Section header: gold § + label + hairline rule that fades out + right-aligned pill.
function SectionHeader({
                           title,
                           className = "mb-2.5",
                           children,
                       }: {
    title: string;
    className?: string;
    children?: React.ReactNode;
}) {
    return (
        <div className={`flex items-center gap-2.5 ${className}`}>
            <span className="font-display leading-none" style={{ fontSize: "15px", color: GOLD }}>
                §
            </span>
            <h2 className={labelCls}>{title}</h2>
            <span
                aria-hidden="true"
                className="h-px flex-1"
                style={{
                    background:
                        "linear-gradient(90deg, rgba(212,175,55,0.4), rgba(255,255,255,0.05) 65%, transparent)",
                }}
            />
            {children}
        </div>
    );
}

export function DashboardSidebar({
                                     status,
                                     portfolioValue,
                                     dailyPnl,
                                     dailyPercent,
                                     totalPnl,
                                     totalReturnPercent,
                                     allTimeHigh,
                                     watchlistItems,
                                     movers,
                                     watchlistLoading,
                                     watchlistAvg,
                                     watchlistSummary,
                                     loadingAssetKey,
                                     assetLoading,
                                     onOpenAsset,
                                 }: DashboardSidebarProps) {
    const avgDir = watchlistAvg == null ? null : watchlistAvg > 0 ? true : watchlistAvg < 0 ? false : null;

    const belowAth =
        allTimeHigh != null && allTimeHigh > 0 ? ((allTimeHigh - portfolioValue) / allTimeHigh) * 100 : null;
    const atAth = belowAth != null && belowAth <= 0.005;

    const pctLine = (n: number | null) =>
        n != null && Number.isFinite(n) ? (
            <div
                className="mt-1 text-[11px] [font-variant-numeric:tabular-nums]"
                style={{ color: colorFor(n), opacity: 0.65 }}
            >
                {formatPercent(n, { sign: "always" })}
            </div>
        ) : null;

    return (
        <div className="flex min-w-0 flex-col gap-4">
            {/* Portfolio */}
            <div className={cardCls}>
                <SectionHeader title="Portfolio">
                    <span
                        className={`inline-flex cursor-default select-none items-center gap-2.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold tracking-[0.02em] transition-colors duration-200 ${pillTone(status.direction)}`}
                    >
                        {status.label}
                    </span>
                </SectionHeader>

                <div className="flex gap-2.5">
                    <div className={tileCls}>
                        <span className={labelCls}>Today's P&amp;L</span>
                        <div
                            className="mt-1 whitespace-nowrap text-[16px] font-bold leading-none [font-variant-numeric:tabular-nums]"
                            style={{ color: dailyPnl >= 0 ? POSITIVE : NEGATIVE }}
                        >
                            {formatAccountingMoney(dailyPnl, { sign: "always" })}
                        </div>
                        {pctLine(dailyPercent)}
                    </div>

                    <div className={tileCls}>
                        <span className={labelCls}>Total Return</span>
                        <div
                            className="mt-1 whitespace-nowrap text-[16px] font-bold leading-none [font-variant-numeric:tabular-nums]"
                            style={{ color: totalPnl > 0 ? POSITIVE : NEGATIVE }}
                        >
                            {formatAccountingMoney(totalPnl, { sign: "always" })}
                        </div>
                        {pctLine(totalReturnPercent)}
                    </div>

                    <div className={tileCls}>
                        <span className={labelCls}>All-Time High</span>
                        <div className="mt-1 whitespace-nowrap text-[16px] font-bold leading-none text-zinc-100 [font-variant-numeric:tabular-nums]">
                            {allTimeHigh != null ? formatAccountingMoney(allTimeHigh) : "—"}
                        </div>
                        {belowAth != null && (
                            <div
                                className="mt-1 text-[11px] [font-variant-numeric:tabular-nums]"
                                style={{ color: atAth ? GOLD : "#a1a1aa" }}
                            >
                                {atAth ? "At all-time high" : `${belowAth.toFixed(2)}% below`}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Watchlist movers */}
            {watchlistLoading || movers.length > 0 ? (
                <div className={`flex min-h-[220px] flex-col justify-between ${cardCls}`}>
                    <div>
                        <SectionHeader title="Watchlist movers" className="mb-2">
                            {watchlistAvg != null && (
                                <span
                                    className={`inline-flex cursor-default select-none items-center gap-2 rounded-full px-2.5 py-1 text-[10.5px] font-bold tracking-[0.04em] transition-colors duration-200 ${pillTone(avgDir)}`}
                                >
                                    TRACKED AVG
                                    <span className="opacity-50">·</span>
                                    <span className="[font-variant-numeric:tabular-nums]">
                                        {watchlistAvg >= 0 ? "+" : ""}
                                        {watchlistAvg.toFixed(2)}%
                                    </span>
                                </span>
                            )}
                        </SectionHeader>

                        {watchlistLoading ? (
                            <div className="flex min-h-[180px] w-full items-center justify-center">
                                <LoadingState />
                            </div>
                        ) : (
                            <>
                                {watchlistSummary && (
                                    <p className="mb-2.5 text-[13px] leading-relaxed text-[#8d8b85]">{watchlistSummary}</p>
                                )}

                                <div>
                                    {movers.map((mover) => {
                                        const item = watchlistItems.find(
                                            (w) => w.ticker === mover.ticker && w.assetType === mover.assetType
                                        );
                                        const perfColor = colorFor(mover.dayGainPercent);
                                        const isLoading = item ? loadingAssetKey === getAssetIdentityKey(item) : false;

                                        return (
                                            <button
                                                key={`${mover.assetType}-${mover.ticker}`}
                                                onClick={() => item && onOpenAsset(item)}
                                                disabled={assetLoading || isLoading}
                                                className={`group/row flex w-full items-center gap-4 rounded-lg border-b border-white/5 px-2 py-2.5 text-left transition-all duration-150 last:border-b-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/25 ${
                                                    isLoading ? "opacity-70" : "hover:bg-white/[0.04]"
                                                }`}
                                            >
                                                <span className="shrink-0 overflow-hidden rounded-full transition-transform duration-150 group-hover/row:scale-105">
                                                    <AssetLogo
                                                        asset={
                                                            {
                                                                ticker: mover.ticker,
                                                                name: mover.name,
                                                                asset_type: mover.assetType,
                                                                logo_url: item?.logo_url,
                                                            } as any
                                                        }
                                                        size={32}
                                                    />
                                                </span>

                                                <div className="grid min-w-0 flex-1 grid-cols-[70px_1fr] items-center">
                                                    <span className="text-[13.5px] font-semibold text-zinc-200">{mover.ticker}</span>
                                                    <span className="truncate pr-3 text-[12px] text-zinc-500">{mover.name}</span>
                                                </div>

                                                <div className="grid shrink-0 grid-cols-[96px_65px_64px] items-center gap-3">
                                                    <span className="text-right text-[13px] font-medium text-zinc-300 [font-variant-numeric:tabular-nums]">
                                                        {mover.price != null
                                                            ? formatAdaptiveMarketPrice(mover.price, mover.currency, mover.unit ?? "Standard")
                                                            : "—"}
                                                    </span>
                                                    <span
                                                        className="text-right text-[12px] [font-variant-numeric:tabular-nums]"
                                                        style={{ color: perfColor }}
                                                    >
                                                        {formatMarketMoney(mover.dayGainAmount, mover.currency, mover.unit ?? "Standard", {
                                                            sign: "always",
                                                        })}
                                                    </span>
                                                    <div className="flex justify-end">
                                                        <PercentageChangeBadge value={mover.dayGainPercent} />
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    );
}