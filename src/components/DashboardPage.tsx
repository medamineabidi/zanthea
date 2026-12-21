import { useState, useEffect, useMemo } from "react";
import { useDashboardMoverLimit } from "@/hooks/useDashboardMoverLimit";
import { PortfolioChart } from "@/components/PortfolioChart";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageShell } from "@/components/shared/PageShell";
import { CenteredState } from "@/components/shared/CenteredState";
import { useAssetLoadingLock } from "@/context/AssetLoadingLockContext";
import { type ChartTimeRange, type PortfolioHistoryResponse, type TimeRange, type WatchlistItem, type Position } from "@/types";
import { type DashboardData, fetchPortfolioHistory } from "@/lib/positionService";
import { normalizeError } from "@/lib/appError";
import { formatAccountingMoney, formatPercent } from "@/lib/format";
import type { CurrencyCode, MoneyUnit } from "@/types";
import { getAssetIdentityKey } from "@/lib/utils";
import { Divider } from "@/components/shared/Divider"
import { DashboardEmptyState, type SuggestedAsset } from "@/components/DashboardEmptyState";
import { ArrowUpRight, ArrowDownRight, Minus, HelpCircle } from "lucide-react";

interface DashboardPageProps {
    selectedTimeRange: TimeRange;
    setSelectedTimeRange: (range: TimeRange) => void;
    onInfoModalOpen: () => void;
    dashboardData: DashboardData;
    availableTimeRanges?: TimeRange[];
    onRefresh?: () => void;
    refreshHistoryKey?: number;
    canonicalPortfolioId: number | null;
    positions: Position[];
    positionsLoading: boolean;
    watchlistItems: WatchlistItem[];
    watchlistLoading: boolean;
    onOpenAsset: (item: WatchlistItem) => void;
    onOpenPosition: (position: Position) => void;
    userName: string;
    onOpenPerformance?: () => void;
    onAddPosition?: () => void;
    onSearchTicker?: () => void;
    onImportCsv?: () => void;
    onAddSuggested?: (asset: SuggestedAsset) => void;
}

const POSITIVE = "#5cc794";
const NEGATIVE = "#dd6b62";

function getGreeting(hour: number): string {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
};

function formatDate(date: Date): string {
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const month = months[date.getMonth()];
    const day = date.getDate();
    const year = date.getFullYear();
    return `${month} ${day}, ${year}`;
}

type AssetType = "Crypto" | "Stock" | "ETF" | "Commodity";

interface TopMover {
    assetType: AssetType;
    ticker: string;
    name: string;
    price: number | null;
    dayGainPercent: number;
    dayGainAmount: number;
    currency: CurrencyCode | null;
    unit: MoneyUnit | null;
}

function getPositionPerformers(positions: Position[]): { top: TopMover[]; bottom: TopMover[] } {
    const valid = positions
        .filter((p) => p.day_change_percent != null)
        .map((p) => ({
            assetType: p.asset_type as AssetType,
            ticker: p.asset_id,
            name: p.name,
            price: null,
            dayGainPercent: p.day_change_percent!,
            dayGainAmount: p.day_change,
            currency: p.source_currency ?? null,
            unit: p.source_unit ?? null,
        }));

    const sortedDesc = [...valid].sort((a, b) => b.dayGainPercent - a.dayGainPercent);
    const sortedAsc = [...valid].sort((a, b) => a.dayGainPercent - b.dayGainPercent);

    const top = sortedDesc.slice(0, 3);
    const bottomFromRest = sortedAsc.filter(
        (p) => !top.some((t) => t.ticker === p.ticker)
    ).slice(0, 3);

    return { top, bottom: bottomFromRest };
}

export function getTopWatchlistMovers(items: WatchlistItem[], limit: number = 5): TopMover[] {
    return items
        .filter((item) => item.dayGainPercent != null)
        .map((item) => ({
            assetType: item.assetType as AssetType,
            ticker: item.ticker,
            name: item.fullName || item.name,
            price: item.currentPrice ?? null,
            dayGainPercent: item.dayGainPercent!,
            dayGainAmount: item.dayGain ?? 0,
            currency: item.currency ?? null,
            unit: item.unit ?? "Standard",
        }))
        .sort((a, b) => b.dayGainPercent - a.dayGainPercent)
        .slice(0, limit);
}

export function DashboardPage({
                                  selectedTimeRange,
                                  setSelectedTimeRange,
                                  onInfoModalOpen,
                                  dashboardData,
                                  availableTimeRanges,
                                  onRefresh,
                                  refreshHistoryKey,
                                  canonicalPortfolioId,
                                  positions,
                                  positionsLoading,
                                  watchlistItems,
                                  watchlistLoading,
                                  onOpenAsset,
                                  onOpenPosition,
                                  userName,
    onOpenPerformance,
    onAddPosition,
    onSearchTicker,
    onImportCsv,
    onAddSuggested,
}: DashboardPageProps) {
    void selectedTimeRange;
    void setSelectedTimeRange;
    void availableTimeRanges;
    void onRefresh;

    const { assetLoading, acquireAssetLock, releaseAssetLock } = useAssetLoadingLock();
    const isGenuinelyEmpty =
        !dashboardData.isLoading &&
        !dashboardData.error &&
        !positionsLoading &&
        positions.length === 0 &&
        dashboardData.investedPrincipal === 0;

    const [loadingAssetKey, setLoadingAssetKey] = useState<string | null>(null);

    const handleOpenAsset = async (item: WatchlistItem) => {
        if (!acquireAssetLock({ ticker: item.ticker, name: item.name || item.ticker, asset_type: item.assetType, provider: item.provider, providerId: item.providerId || item.provider_id })) {
            return;
        }
        setLoadingAssetKey(getAssetIdentityKey(item));

        await new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
        });

        try {
            await onOpenAsset(item);
        } finally {
            setLoadingAssetKey(null);
            releaseAssetLock();
        }
    };

    const handleOpenPosition = async (position: Position) => {
        if (!acquireAssetLock({ ticker: position.asset_id, name: position.name, asset_type: position.asset_type })) {
            return;
        }
        setLoadingAssetKey(`pos-${position.asset_id}`);
        try {
            await onOpenPosition(position);
        } finally {
            setLoadingAssetKey(null);
            releaseAssetLock();
        }
    };

    const [greeting] = useState(() => getGreeting(new Date().getHours()));

    const [chartRange, setChartRange] = useState<ChartTimeRange>("1M");
    const [chartData, setChartData] = useState<PortfolioHistoryResponse["points"]>([]);
    const [chartLoading, setChartLoading] = useState(false);
    const [chartError, setChartError] = useState<string | null>(null);
    const [allTimeHigh, setAllTimeHigh] = useState<number | null>(null);

    useEffect(() => {
        if (canonicalPortfolioId === null) {
            setAllTimeHigh(null);
            return;
        }
        let cancelled = false;
        fetchPortfolioHistory(canonicalPortfolioId, "ALL")
            .then((response) => {
                if (cancelled) return;
                const values = (response.points ?? [])
                    .map((p) => p.portfolio_value)
                    .filter((v) => typeof v === "number" && Number.isFinite(v));
                setAllTimeHigh(values.length > 0 ? values.reduce((max, value) => Math.max(max, value), -Infinity) : null);
            })
            .catch(() => {
                if (!cancelled) setAllTimeHigh(null);
            });
        return () => {
            cancelled = true;
        };
    }, [canonicalPortfolioId, refreshHistoryKey]);

    useEffect(() => {
        if (canonicalPortfolioId === null) {
            setChartData([]);
            setChartError(null);
            return;
        }

        let cancelled = false;
        setChartLoading(true);
        setChartError(null);

        fetchPortfolioHistory(canonicalPortfolioId, chartRange)
            .then((response) => {
                if (cancelled) return;
                setChartData(response.points);
                setChartLoading(false);
            })
             .catch((err) => {
                if (cancelled) return;
                console.error("[CHART] fetchPortfolioHistory failed:", err);
                const norm = normalizeError(err, { operation: "portfolio history" });
                setChartError(norm.userMessage);
                setChartData([]);
                setChartLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [canonicalPortfolioId, chartRange, refreshHistoryKey]);

    const chartPoints = useMemo(
        () =>
            chartData.map((point, idx) => {
                const prevValue = idx > 0 ? chartData[idx - 1].total_value : null;
                const dayChangePercent =
                    prevValue != null && prevValue !== 0
                        ? ((point.total_value - prevValue) / prevValue) * 100
                        : null;
                return {
                    timestamp: new Date(`${point.date}T00:00:00Z`).getTime(),
                    value: point.total_value,
                    total_pnl: point.total_pnl,
                    date: point.date,
                    dayChangePercent,
                };
            }),
        [chartData]
    );

    const {
        portfolioValue,
        dailyPnl,
        dailyPnlPercent,
        totalPnl,
        totalReturnPercent,
        error,
    } = dashboardData;

    const portfolioStatus = useMemo(() => {
        if (totalReturnPercent == null) {
            return { label: "N/A", color: "text-zinc-500", direction: null as boolean | null };
        }
        if (totalReturnPercent < -10) {
            return { label: "UNDERPERFORMING", color: NEGATIVE, direction: false };
        }
        if (totalReturnPercent < -2) {
            return { label: "UNDER PRESSURE", color: "#F59E0B", direction: false };
        }
        if (totalReturnPercent <= 2) {
            return { label: "NEUTRAL", color: "text-zinc-400", direction: null };
        }
        if (totalReturnPercent <= 10) {
            return { label: "POSITIVE", color: POSITIVE, direction: true };
        }
        return { label: "OUTPERFORMING", color: POSITIVE, direction: true };
    }, [totalReturnPercent]);

    const moverLimit = useDashboardMoverLimit();
    const { top: topPositionPerformers, bottom: bottomPositionPerformers } = useMemo(() => getPositionPerformers(positions), [positions]);
    const topWatchlistMovers = useMemo(() => getTopWatchlistMovers(watchlistItems, moverLimit), [watchlistItems, moverLimit]);
    const validWatchlistItems = watchlistItems.filter((item) => item.dayGainPercent != null);
    const watchlistAvg =
        validWatchlistItems.length > 0
            ? validWatchlistItems.reduce((sum, item) => sum + (item.dayGainPercent ?? 0), 0) / validWatchlistItems.length
            : null;

    // One-line summary for the Watchlist Movers card, independent of the
    // top-5 slice shown below it, so the count always reflects the full list.
    const watchlistMoverSummary = useMemo(() => {
        const valid = watchlistItems.filter((item) => item.dayGainPercent != null);
        if (valid.length === 0) return null;
        const up = valid.filter((item) => item.dayGainPercent! > 0).length;
        const down = valid.filter((item) => item.dayGainPercent! < 0).length;
        return `${valid.length} tracked names moving today: ${up} up, ${down} down.`;
    }, [watchlistItems]);

    const briefing = useMemo(() => {
        if (positions.length === 0 && watchlistItems.length === 0) {
            return "Loading your portfolio.";
        }

        const sentences: string[] = [];

        const positionCount = positions.length;
        const positivePositions = positions.filter((p) => p.day_change_percent > 0).length;
        const negativePositions = positions.filter((p) => p.day_change_percent < 0).length;

        const validWatchlistItems = watchlistItems.filter((item) => item.dayGainPercent != null);
        const positiveWatchlist = validWatchlistItems.filter((item) => item.dayGainPercent! > 0).length;
        const negativeWatchlist = validWatchlistItems.filter((item) => item.dayGainPercent! < 0).length;

        const topMovers = topPositionPerformers;
        const bottomMovers = bottomPositionPerformers;

        const strongestPositions = topMovers.filter((m) => m.name).slice(0, 2);
        const weakestPositions = bottomMovers.filter((m) => m.name).slice(0, 2);

        const watchlistLeaders = topWatchlistMovers.filter((m) => m.name).slice(0, 2);
        const watchlistLaggards = watchlistItems
            .filter((item) => item.dayGainPercent != null && item.dayGainPercent < 0 && item.name)
            .sort((a, b) => a.dayGainPercent! - b.dayGainPercent!)
            .slice(0, 2)
            .map((item) => ({
                name: item.fullName || item.name,
                dayGainPercent: item.dayGainPercent!,
            }));

        const pctFormatter = (value: number) => formatPercent(value, { sign: "always" });

        if (positionCount > 0) {
            sentences.push(`Your portfolio currently stands at ${formatAccountingMoney(portfolioValue)} across ${positionCount} ${positionCount === 1 ? "holding" : "holdings"}.`);
        } else {
            sentences.push(`Your portfolio currently stands at ${formatAccountingMoney(portfolioValue)}.`);
        }

        if (dailyPnlPercent != null) {
            const absChange = formatAccountingMoney(dailyPnl, { sign: "always" });
            const pct = pctFormatter(dailyPnlPercent);
            const magnitude = Math.abs(dailyPnlPercent);
            if (dailyPnl > 0) {
                const adverb = magnitude >= 4 ? "sharply higher" : magnitude >= 2 ? "higher" : "slightly higher";
                sentences.push(`Your portfolio is ${adverb} today, up ${pct} and adding ${absChange}.`);
            } else if (dailyPnl < 0) {
                const adverb = magnitude >= 4 ? "sharply lower" : magnitude >= 2 ? "lower" : "slightly lower";
                sentences.push(`Your portfolio is ${adverb} today, down ${pct} and off ${absChange}.`);
            } else {
                sentences.push("Your portfolio is flat today.");
            }
        }

        if (totalReturnPercent != null) {
            const overallPct = pctFormatter(totalReturnPercent);
            const statusLabel = portfolioStatus.label.toLowerCase();
            if (totalReturnPercent > 0) {
                sentences.push(`Overall performance remains positive at ${overallPct}, keeping the portfolio in ${statusLabel} territory.`);
            } else if (totalReturnPercent < 0) {
                sentences.push(`Overall performance remains down ${overallPct}, leaving the portfolio in ${statusLabel} territory.`);
            } else {
                sentences.push(`Overall returns are close to flat, keeping the portfolio in ${statusLabel} territory.`);
            }
        }

        if (positionCount > 0 && (positivePositions > 0 || negativePositions > 0)) {
            if (positivePositions > 0 && negativePositions > 0) {
                const broad = positivePositions >= Math.ceil(positionCount / 2);
                if (broad) {
                    sentences.push(`${positivePositions} of ${positionCount} holdings are higher today, while ${negativePositions} are lower.`);
                } else {
                    sentences.push(`The move is concentrated today, with ${positivePositions} of ${positionCount} holdings higher and ${negativePositions} lower.`);
                }
            } else if (positivePositions > 0) {
                sentences.push(`All ${positionCount} holdings are higher today.`);
            } else if (negativePositions > 0) {
                sentences.push(`All ${positionCount} holdings are lower today.`);
            }
        }

        if (strongestPositions.length > 0) {
            const names = strongestPositions.map((m) => `${m.name} at ${pctFormatter(m.dayGainPercent)}`);
            if (strongestPositions.length === 1) {
                sentences.push(`${strongestPositions[0].name} is the leading holding today, up ${pctFormatter(strongestPositions[0].dayGainPercent)}.`);
            } else {
                sentences.push(`Today's leaders are ${names[0]} and ${names[1]}.`);
            }
        }

        if (weakestPositions.length > 0) {
            const names = weakestPositions.map((m) => `${m.name} at ${pctFormatter(m.dayGainPercent)}`);
            if (weakestPositions.length === 1) {
                sentences.push(`${weakestPositions[0].name} is the weakest holding today, down ${pctFormatter(weakestPositions[0].dayGainPercent)}.`);
            } else {
                sentences.push(`On the weaker side, ${names[0]} and ${names[1]}.`);
            }
        }

        if (validWatchlistItems.length > 0) {
            const majorityWL = positiveWatchlist > negativeWatchlist ? "positive" : negativeWatchlist > positiveWatchlist ? "lower" : "mixed";
            if (majorityWL === "positive") {
                sentences.push("Most of your watchlist is higher today.");
            } else if (majorityWL === "lower") {
                sentences.push("Most of your watchlist is lower today.");
            } else {
                sentences.push("Watchlist movement is mixed today.");
            }
        }

        if (watchlistLeaders.length > 0) {
            const names = watchlistLeaders.map((m) => `${m.name} at ${pctFormatter(m.dayGainPercent)}`);
            if (watchlistLeaders.length === 1) {
                sentences.push(`The strongest name on the watchlist is ${watchlistLeaders[0].name}, up ${pctFormatter(watchlistLeaders[0].dayGainPercent)}.`);
            } else {
                sentences.push(`Leading the watchlist are ${names[0]} and ${names[1]}.`);
            }
        }

        if (watchlistLaggards.length > 0) {
            const names = watchlistLaggards.map((m) => `${m.name} at ${pctFormatter(m.dayGainPercent)}`);
            if (watchlistLaggards.length === 1) {
                sentences.push(`The weakest name on the watchlist is ${watchlistLaggards[0].name}, down ${pctFormatter(watchlistLaggards[0].dayGainPercent)}.`);
            } else {
                sentences.push(`On the weaker side of the watchlist, ${names[0]} and ${names[1]}.`);
            }
        }

        if (validWatchlistItems.length > 0 && positionCount > 0 && (positivePositions > 0 || negativePositions > 0)) {
            const portfolioDirection = totalReturnPercent != null ? (totalReturnPercent > 0 ? "positive" : totalReturnPercent < 0 ? "negative" : "mixed") : "mixed";
            const watchlistDirection = positiveWatchlist > negativeWatchlist ? "positive" : negativeWatchlist > positiveWatchlist ? "negative" : "mixed";
            if (portfolioDirection === "positive" && watchlistDirection === "positive") {
                sentences.push(`Momentum extends beyond your holdings, with the watchlist also moving higher.`);
            } else if (portfolioDirection === "negative" && watchlistDirection === "negative") {
                sentences.push(`Weakness is not limited to the portfolio, with the watchlist lower as well.`);
            } else if (portfolioDirection === "positive" && watchlistDirection === "negative") {
                sentences.push(`Your portfolio is higher today while the watchlist is softer.`);
            } else if (portfolioDirection === "negative" && watchlistDirection === "positive") {
                sentences.push(`While the portfolio is lower, the watchlist is showing stronger movement.`);
            }
        }

        return sentences.join(" ");
    }, [
        portfolioValue,
        dailyPnl,
        dailyPnlPercent,
        totalReturnPercent,
        positions.length,
        portfolioStatus,
        positions,
        watchlistItems,
        topPositionPerformers,
        bottomPositionPerformers,
        topWatchlistMovers,
    ]);

    const lastPoint = chartPoints.length > 0 ? chartPoints[chartPoints.length - 1] : null;

    if (isGenuinelyEmpty) {
        return (
            <DashboardEmptyState
                userName={userName}
                onAddPosition={onAddPosition ?? (() => {})}
                onSearchTicker={onSearchTicker ?? (() => {})}
                onImportCsv={onImportCsv ?? (() => {})}
                onAddSuggested={onAddSuggested ?? (() => {})}
                onInfoModalOpen={onInfoModalOpen}
            />
        );
    }

    return (
        <PageShell
            header={
                <div>
                    <span className="inline-block font-display text-[68px] font-normal leading-[0.68] text-[#D4AF37] mb-5"
                        style={{
                            transform: "scaleX(1.08) translateY(3px)",
                            transformOrigin: "left center",
                        }}
                    >
                    Z
                    </span>

                    <div className="mb-1 flex items-center gap-3">
                        <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-500">
                            {formatDate(new Date())}
                        </p>
                        <button
                            type="button"
                            onClick={onInfoModalOpen}
                            aria-label="FAQ"
                            className="inline-flex h-5.5 w-5.5 items-center justify-center rounded-md border border-zinc-700/40 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 transition-colors"
                        >
                            <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-50 leading-tight mb-4">
                        {greeting}, {userName}
                    </h1>

                    <p className="text-[15px] text-[#8d8b85] leading-[1.6]">
                        {briefing}
                    </p>
                </div>
            }
        >
            {dashboardData.isLoading ? (
                <CenteredState>
                    <LoadingState />
                </CenteredState>
            ) : error ? (
                <CenteredState>
                    <div className="text-center">
                        <p className="font-ui text-lg font-semibold text-rose-400">
                          Failed to load dashboard
                        </p>
                        <p className="mt-2 text-sm text-zinc-500">{error}</p>
                    </div>
                </CenteredState>
            ) : (
                <div className="min-h-0 flex-1 flex flex-col">
                    <div className="w-11/12 mx-auto px-5 sm:px-7 pb-28 flex flex-col min-h-0 flex-1">

                        {/* Performers */}
                        {positionsLoading ? (
                            <div className="mb-6 shrink-0 rounded-2xl border border-white/[0.05] bg-black/[0.35] p-6">
                                <div className="flex items-center justify-center py-8">
                                    <LoadingState />
                                </div>
                            </div>
                        ) : (topPositionPerformers.length > 0 || bottomPositionPerformers.length > 0) ? (
                            <div className="-mt-3 mb-6 flex shrink-0 items-center gap-3 flex-wrap">
                                <div className="flex items-center gap-2 flex-wrap">
                                    {topPositionPerformers.map((mover) => {
                                        const isPositive = mover.dayGainPercent > 0;
                                        const isZero = mover.dayGainPercent === 0;
                                        const perfColor = isPositive ? POSITIVE : isZero ? "#71717a" : NEGATIVE;
                                        const isLoading = loadingAssetKey === `pos-${mover.ticker}`;
                                        const originalPosition = positions.find((p) => p.asset_id === mover.ticker);
                                        const DirectionIcon = isPositive ? ArrowUpRight : isZero ? Minus : ArrowDownRight;
                                        return (
                                            <button
                                                key={`top-${mover.ticker}`}
                                                onClick={() => originalPosition && handleOpenPosition(originalPosition)}
                                                disabled={assetLoading || isLoading}
                                                style={{
                                                    border: isZero ? "1px solid rgba(113,113,122,0.15)" : isPositive ? "1px solid rgba(92,199,148,0.18)" : "1px solid rgba(221,107,98,0.18)",
                                                    backgroundColor: isZero ? "rgba(113,113,122,0.03)" : isPositive ? "rgba(92,199,148,0.03)" : "rgba(221,107,98,0.03)",
                                                    boxShadow: isZero ? "0 0 8px 0px rgba(113,113,122,0.12)" : isPositive ? "0 0 8px 0px rgba(92,199,148,0.15)" : "0 0 8px 0px rgba(221,107,98,0.15)",
                                                }}
                                                className={`inline-flex items-center gap-1.5 h-[32px] px-3 rounded-full text-left transition-all duration-150 ${isLoading ? "opacity-70" : "hover:-translate-y-px"}`}
                                            >
                                                <DirectionIcon
                                                    className="h-3 w-3"
                                                    style={{ color: perfColor }}
                                                />
                                                <span className="text-[11px] font-semibold text-zinc-200 [font-variant-numeric:tabular-nums]">
                                                {mover.ticker}
                                            </span>
                                                <span
                                                    className="text-[10.5px] font-bold [font-variant-numeric:tabular-nums]"
                                                    style={{ color: perfColor }}
                                                >
                                                {isPositive ? "+" : ""}{mover.dayGainPercent.toFixed(2)}%
                                            </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="w-px h-4 bg-white/[0.07]" />
                                <div className="flex items-center gap-2 flex-wrap">
                                    {bottomPositionPerformers.map((mover) => {
                                        const isPositive = mover.dayGainPercent > 0;
                                        const isZero = mover.dayGainPercent === 0;
                                        const perfColor = isPositive ? POSITIVE : isZero ? "#71717a" : NEGATIVE;
                                        const isLoading = loadingAssetKey === `pos-${mover.ticker}`;
                                        const originalPosition = positions.find((p) => p.asset_id === mover.ticker);
                                        const DirectionIcon = isPositive ? ArrowUpRight : isZero ? Minus : ArrowDownRight;
                                        return (
                                            <button
                                                key={`bottom-${mover.ticker}`}
                                                onClick={() => originalPosition && handleOpenPosition(originalPosition)}
                                                disabled={assetLoading || isLoading}
                                                style={{
                                                    border: isZero ? "1px solid rgba(113,113,122,0.15)" : isPositive ? "1px solid rgba(92,199,148,0.18)" : "1px solid rgba(221,107,98,0.18)",
                                                    backgroundColor: isZero ? "rgba(113,113,122,0.03)" : isPositive ? "rgba(92,199,148,0.03)" : "rgba(221,107,98,0.03)",
                                                    boxShadow: isZero ? "0 0 8px 0px rgba(113,113,122,0.12)" : isPositive ? "0 0 8px 0px rgba(92,199,148,0.15)" : "0 0 8px 0px rgba(221,107,98,0.15)",
                                                }}
                                                className={`inline-flex items-center gap-1.5 h-[32px] px-3 rounded-full text-left transition-all duration-150 ${isLoading ? "opacity-70" : "hover:-translate-y-px"}`}
                                            >
                                                <DirectionIcon
                                                    className="h-3 w-3"
                                                    style={{ color: perfColor }}
                                                />
                                                <span className="text-[11px] font-semibold text-zinc-200 [font-variant-numeric:tabular-nums]">
                                                {mover.ticker}
                                            </span>
                                                <span
                                                    className="text-[10.5px] font-bold [font-variant-numeric:tabular-nums]"
                                                    style={{ color: perfColor }}
                                                >
                                                {isPositive ? "+" : ""}{mover.dayGainPercent.toFixed(2)}%
                                            </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : null}

                        <Divider></Divider>
                        <div aria-hidden="true" className="h-7 shrink-0" />

                        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5">
                            <div className="min-h-0 flex flex-col min-w-0 px-2">
                                <PortfolioChart
                                    points={chartPoints}
                                    loading={chartLoading}
                                    error={chartError}
                                    range={chartRange}
                                    onRangeChange={setChartRange}
                                    onOpenPerformance={onOpenPerformance}
                                />
                            </div>
                            <DashboardSidebar
                                status={portfolioStatus}
                                portfolioValue={portfolioValue}
                                dailyPnl={dailyPnl}
                                dailyPercent={lastPoint?.dayChangePercent ?? null}
                                totalPnl={totalPnl}
                                totalReturnPercent={totalReturnPercent}
                                allTimeHigh={allTimeHigh}
                                watchlistItems={watchlistItems}
                                movers={topWatchlistMovers}
                                watchlistLoading={watchlistLoading}
                                watchlistAvg={watchlistAvg}
                                watchlistSummary={watchlistMoverSummary}
                                loadingAssetKey={loadingAssetKey}
                                assetLoading={assetLoading}
                                onOpenAsset={handleOpenAsset}
                            />
                        </div>
                    </div>
                </div>
            )}
        </PageShell>
    );
}
