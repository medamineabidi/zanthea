import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { DashboardPage } from "@/components/DashboardPage";
import type { Position, WatchlistItem, TimeRange } from "@/types";
import type { DashboardData } from "@/lib/positionService";

vi.mock("@/components/shared/LoadingState", () => ({
    LoadingState: () => <div data-testid="loading-state">Loading...</div>,
}));

vi.mock("@/components/shared/PageShell", () => ({
    PageShell: ({ header, children }: { header: React.ReactNode; children: React.ReactNode }) => (
        <div data-testid="page-shell">
            <div data-testid="page-header">{header}</div>
            <div data-testid="page-content">{children}</div>
        </div>
    ),
}));

vi.mock("@/components/shared/Divider", () => ({
    Divider: () => <div data-testid="divider" />,
}));

vi.mock("@/components/shared/CenteredState", () => ({
    CenteredState: ({ children }: { children: React.ReactNode }) => (
        <div data-testid="centered-state">{children}</div>
    ),
}));

vi.mock("@/context/AssetLoadingLockContext", () => ({
    useAssetLoadingLock: () => ({
        assetLoading: false,
        acquireAssetLock: vi.fn(() => true),
        releaseAssetLock: vi.fn(),
    }),
}));

vi.mock("@/lib/positionService", async () => {
    const actual = await vi.importActual<Record<string, unknown>>("@/lib/positionService");
    return {
        ...actual,
        fetchPortfolioHistory: vi.fn(() => Promise.resolve([])),
    };
});

vi.mock("@/lib/format", () => ({
    formatAccountingMoney: vi.fn((v: number) => `$${v.toFixed(2)}`),
    formatAdaptiveMarketPrice: vi.fn((v: number) => `$${v.toFixed(2)}`),
    formatMarketMoney: vi.fn((v: number) => `$${v.toFixed(2)}`),
    formatPercent: vi.fn((v: number) => `${v.toFixed(2)}%`),
}));

vi.mock("@/components/AssetLogo", () => ({
    AssetLogo: () => <div data-testid="asset-logo" />,
}));

vi.mock("recharts", () => ({
    Area: () => null,
    Bar: () => null,
    Cell: () => null,
    Tooltip: () => null,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    ComposedChart: () => null,
    ReferenceDot: () => null,
    XAxis: () => null,
    YAxis: () => null,
    useYAxisScale: () => null,
}));

vi.mock("lucide-react", () => ({
    ArrowUpRight: () => <div data-testid="arrow-up-right" />,
    ArrowDownRight: () => <div data-testid="arrow-down-right" />,
    Minus: () => <div data-testid="minus" />,
    HelpCircle: () => <div data-testid="help-circle" />,
}));

vi.mock("@tauri-apps/api/core", () => ({
    isTauri: vi.fn(() => false),
    invoke: vi.fn(),
}));

vi.mock("@tauri-apps/api/window", () => ({
    currentMonitor: vi.fn().mockResolvedValue(null),
    getCurrentWindow: vi.fn(() => ({
        onMoved: vi.fn().mockResolvedValue(() => {}),
        onResized: vi.fn().mockResolvedValue(() => {}),
        onScaleChanged: vi.fn().mockResolvedValue(() => {}),
    })),
}));
vi.mock("@/components/DashboardEmptyState", () => ({
    DashboardEmptyState: (props: Record<string, unknown>) => (
        <div data-testid="dashboard-empty-state" data-username={props.userName as string}>
            Dashboard Empty State
        </div>
    ),
}));

vi.mock("@/components/shared/PercentageChangeBadge", () => ({
    PercentageChangeBadge: () => <div data-testid="pct-badge" />,
}));

vi.mock("@/components/shared/SegmentedToggle", () => ({
    SegmentedToggle: () => <div data-testid="segmented-toggle" />,
}));

vi.mock("@/components/Sparkline", () => ({
    Sparkline: () => <div data-testid="sparkline" />,
    clearHistoryCache: vi.fn(),
}));

function makeDashboardData(overrides: Partial<DashboardData> = {}): DashboardData {
    return {
        portfolioValue: 0,
        investedPrincipal: 0,
        dailyPnl: 0,
        dailyPnlPercent: null,
        totalPnl: 0,
        totalReturnPercent: null,
        recentActivity: [],
        lastUpdated: null,
        lastRefreshedAt: null,
        isLoading: false,
        error: null,
        ...overrides,
    };
}

const defaultProps = {
    selectedTimeRange: "1W" as const,
    setSelectedTimeRange: vi.fn(),
    onInfoModalOpen: vi.fn(),
    dashboardData: makeDashboardData(),
    availableTimeRanges: ["1W", "1M", "1Y", "YTD"] as TimeRange[],
    onRefresh: vi.fn(),
    refreshHistoryKey: 0,
    canonicalPortfolioId: 1,
    positions: [] as Position[],
    positionsLoading: false,
    watchlistItems: [] as WatchlistItem[],
    watchlistLoading: false,
    onOpenAsset: vi.fn(),
    onOpenPosition: vi.fn(),
    userName: "TestUser",
    onOpenPerformance: vi.fn(),
    onAddPosition: vi.fn(),
    onSearchTicker: vi.fn(),
    onImportCsv: vi.fn(),
    onAddSuggested: vi.fn(),
};

function makeWatchlistItem(overrides: Partial<WatchlistItem> = {}): WatchlistItem {
    return {
        id: "watch-1",
        assetId: 1,
        ticker: "TSLA",
        fullName: "Tesla Inc.",
        name: "Tesla",
        assetType: "Stock",
        currentPrice: 200,
        currency: "USD",
        price_currency: "USD",
        unit: "Standard",
        dayGain: 5,
        dayGainPercent: 2.5,
        marketCap: 600000000,
        volume: 10000000,
        ath: 314,
        atl: 101,
        week_52_high: 314,
        week_52_low: 101,
        beta: 2.1,
        peRatio: 50,
        ...overrides,
    };
}

function makePosition(overrides: Partial<Position> = {}): Position {
    return {
        asset_id: "AAPL",
        name: "Apple Inc.",
        asset_type: "Stock",
        exchange: "NASDAQ",
        source_currency: "USD",
        source_unit: "Standard",
        shares: 10,
        average_cost: 150,
        cost_basis: 1500,
        current_price: 180,
        market_value: 1800,
        day_change: 5,
        day_change_percent: 2.85,
        unrealized_gain: 300,
        unrealized_gain_percent: 20,
        fees: 0,
        dividends_total: 0,
        dividends_ttm: 0,
        trailing_per_share: 0,
        yield_pct: 0,
        yield_on_cost: 0,
        logo_url: null,
        lots: 10,
        ...overrides,
    };
}

describe("DashboardPage empty-state decision", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("renders DashboardEmptyState when portfolio has no positions and no transactions", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={false}
                dashboardData={makeDashboardData({
                    portfolioValue: 0,
                    investedPrincipal: 0,
                    totalPnl: 0,
                    recentActivity: [],
                    isLoading: false,
                    error: null,
                })}
            />,
        );

        expect(screen.getByTestId("dashboard-empty-state")).toBeInTheDocument();
        expect(screen.getByText("Dashboard Empty State")).toBeInTheDocument();
    });

    it("renders the normal Dashboard when there is at least one position", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[makePosition()]}
                positionsLoading={false}
                dashboardData={makeDashboardData({
                    portfolioValue: 1800,
                    investedPrincipal: 1500,
                    totalPnl: 300,
                    recentActivity: [],
                })}
            />,
        );

        expect(screen.queryByTestId("dashboard-empty-state")).not.toBeInTheDocument();
    });

    it("renders the normal Dashboard when dashboard data is still loading (not treated as empty)", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={false}
                dashboardData={makeDashboardData({ isLoading: true, error: null })}
            />,
        );

        expect(screen.queryByTestId("dashboard-empty-state")).not.toBeInTheDocument();
    });

    it("renders the normal Dashboard when dashboard data has an error (not treated as empty)", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={false}
                dashboardData={makeDashboardData({ isLoading: false, error: "Fetch failed" })}
            />,
        );

        expect(screen.queryByTestId("dashboard-empty-state")).not.toBeInTheDocument();
    });

    it("renders the normal Dashboard when positions are still loading (not treated as empty)", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={true}
                dashboardData={makeDashboardData({ isLoading: false, error: null })}
            />,
        );

        expect(screen.queryByTestId("dashboard-empty-state")).not.toBeInTheDocument();
    });

    it("renders DashboardEmptyState even when totalPnl is non-zero due to historical transactions", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={false}
                dashboardData={makeDashboardData({
                    portfolioValue: 0,
                    investedPrincipal: 0,
                    totalPnl: 500,
                    recentActivity: [
                        { title: "Transaction added", detail: "Buy - AAPL" },
                        { title: "Transaction added", detail: "Sell - AAPL" },
                    ],
                })}
            />,
        );

        expect(screen.getByTestId("dashboard-empty-state")).toBeInTheDocument();
    });

    it("watchlist items alone do not prevent the empty state", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={false}
                watchlistItems={[makeWatchlistItem()]}
                dashboardData={makeDashboardData()}
            />,
        );

        expect(screen.getByTestId("dashboard-empty-state")).toBeInTheDocument();
    });

    it("watchlist items with positions render the normal Dashboard", () => {
        render(
            <DashboardPage
                {...defaultProps}
                positions={[makePosition()]}
                positionsLoading={false}
                watchlistItems={[makeWatchlistItem()]}
                dashboardData={makeDashboardData({
                    portfolioValue: 1800,
                    investedPrincipal: 1500,
                    totalPnl: 300,
                })}
            />,
        );

        expect(screen.queryByTestId("dashboard-empty-state")).not.toBeInTheDocument();
    });

    it("transitioning from positions to no-positions renders DashboardEmptyState", () => {
        const { rerender } = render(
            <DashboardPage
                {...defaultProps}
                positions={[makePosition()]}
                positionsLoading={false}
                dashboardData={makeDashboardData({
                    portfolioValue: 1800,
                    investedPrincipal: 1500,
                    totalPnl: 300,
                })}
            />,
        );

        expect(screen.queryByTestId("dashboard-empty-state")).not.toBeInTheDocument();

        rerender(
            <DashboardPage
                {...defaultProps}
                positions={[]}
                positionsLoading={false}
                dashboardData={makeDashboardData({
                    portfolioValue: 0,
                    investedPrincipal: 0,
                    totalPnl: 300,
                    recentActivity: [
                        { title: "Transaction added", detail: "Buy - AAPL" },
                        { title: "Transaction added", detail: "Sell - AAPL" },
                    ],
                })}
            />,
        );

        expect(screen.getByTestId("dashboard-empty-state")).toBeInTheDocument();
    });
});
