import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AllocationPage } from "@/components/AllocationPage";
import type { Position } from "@/types";

const mockGetPositions = vi.fn();
const mockGetDashboard = vi.fn();
const mockGetCanonicalPortfolioId = vi.fn();

vi.mock("@/lib/positionService", () => ({
    getPositions: (...args: any[]) => mockGetPositions(...args),
    getCanonicalPortfolioId: () => mockGetCanonicalPortfolioId(),
    adaptPosition: (p: any) => p,
}));

vi.mock("@/api/portfolios", () => ({
    getDashboard: (...args: any[]) => mockGetDashboard(...args),
}));

vi.mock("framer-motion", () => ({
    motion: {
        div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    },
}));

vi.mock("@/components/shared/Divider", () => ({
    Divider: () => <div data-testid="divider" />,
}));

vi.mock("@/components/shared/LoadingState", () => ({
    LoadingState: () => <div data-testid="loading" />,
}));

vi.mock("@/components/shared/PageHeader", () => ({
    PageHeader: ({ title }: { title: string }) => <div data-testid="page-header">{title}</div>,
}));

vi.mock("@/components/shared/PageShell", () => ({
    PageShell: ({ children }: any) => <div data-testid="page-shell">{children}</div>,
}));

vi.mock("@/components/shared/CenteredState", () => ({
    CenteredState: ({ children }: any) => <div data-testid="centered-state">{children}</div>,
}));

vi.mock("@/components/shared/ScrollFade", () => ({
    ScrollFade: ({ children }: any) => <div data-testid="scroll-fade">{children}</div>,
}));

vi.mock("@/components/shared/SegmentedToggle", () => ({
    SegmentedToggle: () => <div data-testid="segmented-toggle" />,
}));

vi.mock("@/components/AssetLogo", () => ({
    AssetLogo: () => <div data-testid="asset-logo" />,
}));

vi.mock("@/lib/allocationColorService", () => ({
    getAllocationColor: () => "#3B82F6",
    blendColors: () => "#3B82F6",
}));

vi.mock("@/lib/format", () => ({
    formatAccountingMoney: (v: number) => `$${v.toFixed(2)}`,
    formatPercent: (v: number) => `${v.toFixed(1)}%`,
    formatShares: (v: number) => `${v}`,
    formatMarketMoney: (v: number) => `$${v.toFixed(2)}`,
}));

const mockPosition: Position = {
    asset_id: "AAPL",
    name: "Apple Inc.",
    asset_type: "Stock",
    exchange: "XNAS",
    source_currency: "USD",
    source_unit: "Standard",
    shares: 20,
    average_cost: 280.0,
    cost_basis: 5600.0,
    current_price: 333.69,
    market_value: 6673.8,
    day_change: 67.4,
    day_change_percent: 1.02,
    unrealized_gain: 1073.8,
    unrealized_gain_percent: 19.18,
    fees: 0,
    dividends_total: 0,
    dividends_ttm: 0,
    trailing_per_share: 0,
    yield_pct: 0,
    yield_on_cost: 0,
    logo_url: null,
    lots: 1,
};

beforeEach(() => {
    vi.clearAllMocks();
    mockGetCanonicalPortfolioId.mockReturnValue(1);
});

describe("AllocationPage Portfolio Value", () => {
    it("donut center displays total_value (holdings market value) when cash is negative, not total_pnl", async () => {
        // Affected scenario: opening_balance=0, purchase 20@$280, current price 333.69
        // total_value=6673.8, cash_balance=-5600.0, portfolio_value=6673.8, total_pnl=1073.8
        mockGetPositions.mockResolvedValue([mockPosition]);
        mockGetDashboard.mockResolvedValue({
            total_value: 6673.8,
            portfolio_value: 6673.8,
            cash_balance: -5600.0,
            total_pnl: 1073.8,
            opening_balance: 0.0,
            net_external_capital: 0.0,
            daily_change: 67.4,
            daily_change_percent: 1.02,
            positions: [mockPosition],
        });

        render(<AllocationPage />);

        await waitFor(() => {
            expect(screen.queryByTestId("loading")).not.toBeInTheDocument();
        });

        // Donut center label reads "Market value" (no cash slice when cash is negative)
        const marketValueLabel = screen.getAllByText("Market value");
        expect(marketValueLabel.length).toBeGreaterThan(0);

        // Donut center value = total_value (6673.80), NOT total_pnl (1073.80),
        // NOT total_value + cash_balance (which would be 1073.80 = total_pnl)
        const displayedValue = screen.getAllByText("$6673.80");
        expect(displayedValue.length).toBeGreaterThan(0);
    });

    it("donut center displays net liquid value (holdings + positive cash) and label says 'Net liquid value' when cash is positive", async () => {
        // Positive cash scenario: portfolios holdings=600, cash_balance=500
        // Backend canonical portfolio_value = 600 (holdings only, NOT 1100)
        // Allocation shows net liquid value (1100) because cash appears as a pie slice
        const positiveCashPosition: Position = {
            ...mockPosition,
            market_value: 600.0,
            cost_basis: 500.0,
            average_cost: 50.0,
            shares: 10,
            current_price: 60.0,
            unrealized_gain: 100.0,
            unrealized_gain_percent: 20.0,
        };

        mockGetPositions.mockResolvedValue([positiveCashPosition]);
        mockGetDashboard.mockResolvedValue({
            total_value: 600.0,
            portfolio_value: 600.0,
            cash_balance: 500.0,
            total_pnl: 100.0,
            opening_balance: 1000.0,
            net_external_capital: 1000.0,
            daily_change: 6.0,
            positions: [positiveCashPosition],
        });

        render(<AllocationPage />);

        await waitFor(() => {
            expect(screen.queryByTestId("loading")).not.toBeInTheDocument();
        });

        // Label should be "Net liquid value" (not "Market value") when cash slice is present
        const netLiquidLabel = screen.getAllByText("Net liquid value");
        expect(netLiquidLabel.length).toBeGreaterThan(0);

        // Donut center = net liquid value = 600 + 500 = 1100
        // This is NOT the canonical portfolio_value (600), it's holdings + available cash
        const displayedValue = screen.getAllByText("$1100.00");
        expect(displayedValue.length).toBeGreaterThan(0);
    });

    it("allocation percentages are based on total holdings market value (not total_value + negative cash)", async () => {
        // When cash is negative, Cash is NOT a slice, so percentages should sum to 100%
        // of holdings only, NOT be diluted by the negative cash.
        mockGetPositions.mockResolvedValue([mockPosition]);
        mockGetDashboard.mockResolvedValue({
            total_value: 6673.8,
            portfolio_value: 6673.8,
            cash_balance: -5600.0,
            total_pnl: 1073.8,
            opening_balance: 0.0,
            net_external_capital: 0.0,
            daily_change: 67.4,
            daily_change_percent: 1.02,
            positions: [mockPosition],
        });

        render(<AllocationPage />);

        await waitFor(() => {
            expect(screen.queryByTestId("loading")).not.toBeInTheDocument();
        });

        // Single position percentage reflects holdings relative to holdings market value.
        const percentage = screen.getAllByText("100.0%");
        expect(percentage.length).toBeGreaterThan(0);
    });

    it("does not fabricate cash slice when cash_balance is null", async () => {
        mockGetPositions.mockResolvedValue([mockPosition]);
        mockGetDashboard.mockResolvedValue({
            total_value: 6673.8,
            portfolio_value: 6673.8,
            cash_balance: null,
            total_pnl: 1073.8,
            opening_balance: 0.0,
            net_external_capital: 0.0,
            daily_change: 67.4,
            daily_change_percent: 1.02,
            positions: [mockPosition],
        });

        render(<AllocationPage />);

        await waitFor(() => {
            expect(screen.queryByTestId("loading")).not.toBeInTheDocument();
        });

        const marketValueLabel = screen.getAllByText("Market value");
        expect(marketValueLabel.length).toBeGreaterThan(0);
        expect(screen.queryByText("Cash")).not.toBeInTheDocument();
    });

    it("treats zero cash as genuine zero and does not show cash slice", async () => {
        mockGetPositions.mockResolvedValue([mockPosition]);
        mockGetDashboard.mockResolvedValue({
            total_value: 6673.8,
            portfolio_value: 6673.8,
            cash_balance: 0,
            total_pnl: 1073.8,
            opening_balance: 0.0,
            net_external_capital: 0.0,
            daily_change: 67.4,
            daily_change_percent: 1.02,
            positions: [mockPosition],
        });

        render(<AllocationPage />);

        await waitFor(() => {
            expect(screen.queryByTestId("loading")).not.toBeInTheDocument();
        });

        expect(screen.getAllByText("Market value").length).toBeGreaterThan(0);
        expect(screen.queryByText("Cash")).not.toBeInTheDocument();
    });
    it("treats missing cash_balance as unavailable", async () => {
        mockGetPositions.mockResolvedValue([mockPosition]);
        mockGetDashboard.mockResolvedValue({
            total_value: 6673.8,
            portfolio_value: 6673.8,
            total_pnl: 1073.8,
            opening_balance: 0.0,
            net_external_capital: 0.0,
            daily_change: 67.4,
            daily_change_percent: 1.02,
            positions: [mockPosition],
        } as any);

        render(<AllocationPage />);

        await waitFor(() => {
            expect(screen.queryByTestId("loading")).not.toBeInTheDocument();
        });

        expect(screen.getAllByText("Market value").length).toBeGreaterThan(0);
        expect(screen.queryByText("Cash")).not.toBeInTheDocument();
    });
});
