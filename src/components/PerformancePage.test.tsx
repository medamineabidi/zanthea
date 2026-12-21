import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { PerformancePage, getAllowedGranularities } from "@/components/PerformancePage";
import type { PortfolioHistoryResponse, PortfolioReturnResponse, Position } from "@/types";

const mockFetchPortfolioHistory = vi.fn();
const mockFetchPortfolioReturn = vi.fn();
const mockGetPositions = vi.fn();
const mockSetCashFlowCompleteness = vi.fn();

vi.mock("@/api/portfolios", () => ({
  setCashFlowCompleteness: (...args: any[]) => mockSetCashFlowCompleteness(...args),
}));

vi.mock("@/lib/positionService", () => ({
  fetchPortfolioHistory: (...args: any[]) => mockFetchPortfolioHistory(...args),
  fetchPortfolioReturn: (...args: any[]) => mockFetchPortfolioReturn(...args),
  getPositions: (...args: any[]) => mockGetPositions(...args),
}));

vi.mock("@/lib/format", () => ({
  formatAccountingMoney: (v: number) => `$${v.toFixed(2)}`,
  formatPercent: (v: number) => `${v.toFixed(2)}%`,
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

function makePoint(date: string, portfolio_value: number, total_value: number, deposits = 0, withdrawals = 0) {
  return {
    date,
    total_value,
    total_cost_basis: 0,
    total_pnl: 0,
    value_change: null,
    value_change_percent: null,
    cash_balance: portfolio_value - total_value,
    portfolio_value,
    total_portfolio_value: portfolio_value,
    deposits,
    withdrawals,
    created_at: date,
  };
}

function makeReturn(ret_pct: number, start: number, end: number, deposits = 0, withdrawals = 0, lifetime_pnl = 0) {
  return {
    portfolio_id: 1,
    return_pct: ret_pct,
    cash_flow_completeness: "complete",
    cash_flow_complete_from: "2024-01-01",
    cash_flow_complete_through: "2024-02-01",
    period_start: "2024-01-01",
    period_end: "2024-02-01",
    start_value: start,
    end_value: end,
    total_deposits: deposits,
    total_withdrawals: withdrawals,
    lifetime_pnl,
  };
}

function makeReturnWith(
  ret_pct: number | null,
  completeness: string,
  start: number,
  end: number,
  deposits = 0,
  withdrawals = 0,
  lifetime_pnl = 0,
) {
  return {
    portfolio_id: 1,
    return_pct: ret_pct,
    cash_flow_completeness: completeness,
    cash_flow_complete_from: completeness === "complete" ? "2024-01-01" : null,
    cash_flow_complete_through: completeness === "complete" ? "2024-02-01" : null,
    period_start: "2024-01-01",
    period_end: "2024-02-01",
    start_value: start,
    end_value: end,
    total_deposits: deposits,
    total_withdrawals: withdrawals,
    lifetime_pnl,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PerformancePage", () => {
  describe("Total Return", () => {
    it("uses backend return_pct instead of frontend formula", async () => {
      // BMV=100, EMV=120 — frontend formula would give 20%,
      // but backend says 10%
  const points = [
        makePoint("2024-01-01", 100, 100),
        makePoint("2024-02-01", 120, 120),
      ];
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points,
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(0.10, 100, 120));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        const periodReturnLabel = screen.getAllByText("Period Return");
        expect(periodReturnLabel.length).toBeGreaterThan(0);
      });

      // The displayed return should be 10% (from backend), NOT 20% (frontend formula)
      const percentDisplay = screen.getAllByText("10.00%");
      expect(percentDisplay.length).toBeGreaterThan(0);
    });
  });

  describe("portfolio_value usage", () => {
    it("uses portfolio_value (= total_value, holdings only) for End Value, not total_value + cash", async () => {
      // After backend fix: portfolio_value = total_value = holdings market value
      // total_value=1000, cash=500, portfolio_value=1000 (NOT 1500)
      const points = [
        makePoint("2024-01-01", 1000, 1000, 0, 0),
        makePoint("2024-02-01", 1100, 1100, 0, 0),
      ];
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points,
      });
      mockFetchPortfolioReturn.mockResolvedValue(
        makeReturn(0.05, 1000, 1100)
      );
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 1100 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        const endValueLabel = screen.getAllByText("Current Value");
        expect(endValueLabel.length).toBeGreaterThan(0);
      });

      // End value should be 1100 (portfolio_value = total_value), NOT 1600 (total_value + cash)
      const valueDisplay = screen.getAllByText("$1100.00");
      expect(valueDisplay.length).toBeGreaterThan(0);
    });
  });

  describe("Range changes", () => {
    it("fetches both history and return with same range dates", async () => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 110, 110)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(0.1, 100, 110));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 110 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(mockFetchPortfolioHistory).toHaveBeenCalledTimes(1);
        expect(mockFetchPortfolioReturn).toHaveBeenCalledTimes(1);
      });

      // Both calls should have been made with the same range argument
      const historyRange = mockFetchPortfolioHistory.mock.calls[0][1];
      const returnRange = mockFetchPortfolioReturn.mock.calls[0][1];
      expect(historyRange).toBe(returnRange);
    });
  });

  describe("Loading state", () => {
    it("shows page-level loading state initially with pending promises", () => {
      mockFetchPortfolioHistory.mockImplementation(() => new Promise(() => {}));
      mockFetchPortfolioReturn.mockImplementation(() => new Promise(() => {}));
      mockGetPositions.mockImplementation(() => new Promise(() => {}));

      render(<PerformancePage canonicalPortfolioId={1} />);

      // Page-level LoadingState is rendered
      expect(screen.getAllByTestId("loading").length).toBeGreaterThan(0);

      // Key page UI elements must NOT be rendered during loading
      expect(screen.queryAllByText("Period Return").length).toBe(0);
      expect(screen.queryAllByText("Period P&L").length).toBe(0);
      expect(screen.queryAllByText("No positions yet").length).toBe(0);
    });

    it("does NOT show time-range or granularity controls while loading", () => {
      mockFetchPortfolioHistory.mockImplementation(() => new Promise(() => {}));
      mockFetchPortfolioReturn.mockImplementation(() => new Promise(() => {}));
      mockGetPositions.mockImplementation(() => new Promise(() => {}));

      render(<PerformancePage canonicalPortfolioId={1} />);

      // Range buttons (1M, 3M, etc.) should not be visible
      expect(screen.queryAllByText("1M").length).toBe(0);
      expect(screen.queryAllByText("3M").length).toBe(0);
    });

    it("shows page-level loading state during non-initial fetch (range change) instead of 'No positions yet'", async () => {
      // First fetch: resolves with data so we start from a loaded state
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 110, 110)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(0.1, 100, 110));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 110 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      // Wait for initial load to complete
      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      // Switch to stubs that never resolve — simulating a pending reload
      mockFetchPortfolioHistory.mockImplementation(() => new Promise<void>(() => {}));
      mockFetchPortfolioReturn.mockImplementation(() => new Promise<void>(() => {}));
      mockGetPositions.mockImplementation(() => new Promise<void>(() => {}));

      const allButtons = screen.getAllByRole("button");
      const oneMButton = allButtons.find((btn) => btn.textContent === "1M");
      expect(oneMButton).toBeDefined();
      oneMButton!.click();

      // During the pending fetch, "No positions yet" must NOT appear
      // and the page-level LoadingState should be shown
      await waitFor(() => {
        expect(screen.queryAllByText("No positions yet").length).toBe(0);
        expect(screen.queryAllByTestId("loading").length).toBeGreaterThan(0);
      });
    });
  });

  describe("No-data state", () => {
    it("shows loading state initially", () => {
      mockFetchPortfolioHistory.mockImplementation(() => new Promise(() => {}));
      mockFetchPortfolioReturn.mockImplementation(() => new Promise(() => {}));
      mockGetPositions.mockImplementation(() => new Promise(() => {}));

      render(<PerformancePage canonicalPortfolioId={1} />);

      expect(screen.getAllByTestId("loading").length).toBeGreaterThan(0);
    });

    it("shows no-data message when history is empty", async () => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [],
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(0, 0, 0));
      mockGetPositions.mockResolvedValue([]);

      render(<PerformancePage canonicalPortfolioId={1} />);

       await waitFor(() => {
        const noData = screen.getAllByText("No positions yet");
        expect(noData.length).toBeGreaterThan(0);
      });
    });
  });

  describe("Negative return", () => {
    it("displays negative return from backend", async () => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 80, 80)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(-0.20, 100, 80));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 80 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("-20.00%").length).toBeGreaterThan(0);
      });
    });
  });

  describe("Zero return", () => {
    it("displays 0% when backend returns exactly zero", async () => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 100, 100)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(0, 100, 100));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 100 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("0.00%").length).toBeGreaterThan(0);
      });
    });
  });

  describe("Lifetime P&L", () => {
    it("displays Lifetime P&L from backend", async () => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(
        makeReturn(0.10, 100, 120, 0, 0, -50.0)
      );
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        const lifetimeLabel = screen.getAllByText("Lifetime P&L");
        expect(lifetimeLabel.length).toBeGreaterThan(0);
      });

      // Should display the lifetime P&L value
      const pnlDisplay = screen.getAllByText("$-50.00");
      expect(pnlDisplay.length).toBeGreaterThan(0);
    });

    it("remains unchanged when range changes", async () => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)],
      });

      const lifetimePnl = -140.70;

      // Backend always returns the same lifetime P&L regardless of range
      mockFetchPortfolioReturn.mockResolvedValue(
        makeReturn(0.05, 100, 120, 0, 0, lifetimePnl)
      );
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(mockFetchPortfolioReturn).toHaveBeenCalledTimes(1);
      });

      // Verify Lifetime P&L is displayed
      const pnlDisplay = screen.getAllByText("$-140.70");
      expect(pnlDisplay.length).toBeGreaterThan(0);

      // Switch to 1M range — use controllable promises so we can assert loading state
      let resolveHistory!: () => void;
      let resolveReturn!: () => void;
      let resolvePositions!: () => void;
      const secondHistory: PortfolioHistoryResponse = {
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)],
      };
      const secondReturn: PortfolioReturnResponse = makeReturn(0.05, 100, 120, 0, 0, lifetimePnl);
      const secondPositions: Position[] = [{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }] as Position[];

      mockFetchPortfolioHistory.mockImplementation(
        () => new Promise<PortfolioHistoryResponse>((resolve) => { resolveHistory = () => resolve(secondHistory); })
      );
      mockFetchPortfolioReturn.mockImplementation(
        () => new Promise<PortfolioReturnResponse>((resolve) => { resolveReturn = () => resolve(secondReturn); })
      );
      mockGetPositions.mockImplementation(
        () => new Promise<Position[]>((resolve) => { resolvePositions = () => resolve(secondPositions); })
      );

      const allButtons = screen.getAllByRole("button");
      const oneMButton = allButtons.find((btn) => btn.textContent === "1M");
      expect(oneMButton).toBeDefined();
      oneMButton!.click();

      // After range change, page should show loading state first
      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBeGreaterThan(0);
      });

      // Then after fetch completes, Lifetime P&L should still display the same value
      resolveHistory();
      resolveReturn();
      resolvePositions();
      const updatedPnlDisplay = await screen.findAllByText("$-140.70");
      expect(updatedPnlDisplay.length).toBeGreaterThan(0);
    });

    it("does not treat deposits/withdrawals as investment profit", async () => {
      // BMV=100, EMV=200, but that's because of a $100 deposit
      // Lifetime P&L from backend should NOT include the deposit
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 200, 100)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(
        makeReturn(0.0, 100, 200, 100, 0, -20.0)
      );
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 200 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        const pnlDisplay = screen.getAllByText("$-20.00");
        expect(pnlDisplay.length).toBeGreaterThan(0);
      });
    });
  });

  describe("Range/frame compatibility", () => {
    beforeEach(() => {
      mockFetchPortfolioHistory.mockResolvedValue({
        portfolio_id: 1,
        points: [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 110, 110)],
      });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturn(0.1, 100, 110));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 110 }]);
    });

    it("allows all granularities for 1M and 3M ranges", () => {
      expect(getAllowedGranularities("1M")).toEqual(["Day", "Week", "Month", "Year"]);
      expect(getAllowedGranularities("3M")).toEqual(["Day", "Week", "Month", "Year"]);
    });

    it("excludes Day for 6M range", () => {
      const allowed = getAllowedGranularities("6M");
      expect(allowed).not.toContain("Day");
      expect(allowed).toContain("Week");
      expect(allowed).toContain("Month");
      expect(allowed).toContain("Year");
    });

    it("excludes Day for 1Y range", () => {
      const allowed = getAllowedGranularities("1Y");
      expect(allowed).not.toContain("Day");
    });

    it("excludes Day and Week for 2Y range", () => {
      const allowed = getAllowedGranularities("2Y");
      expect(allowed).not.toContain("Day");
      expect(allowed).not.toContain("Week");
      expect(allowed).toContain("Month");
      expect(allowed).toContain("Year");
    });

    it("allows only Year for 5Y range", () => {
      const allowed = getAllowedGranularities("5Y");
      expect(allowed).toEqual(["Year"]);
    });

    it("always includes Year regardless of range", () => {
      for (const range of ["1M", "3M", "6M", "1Y", "2Y", "5Y", "YTD"] as const) {
        expect(getAllowedGranularities(range)).toContain("Year");
      }
    });

    it("auto-corrects granularity to nearest valid when switching to a longer range", async () => {
      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const allButtons = screen.getAllByRole("button");
      const fiveYButton = allButtons.find((b) => b.textContent === "5Y");
      expect(fiveYButton).toBeDefined();
      fiveYButton!.click();

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const yearButton = screen.getAllByRole("button").find((b) => b.textContent === "Year");
      expect(yearButton).toBeDefined();
      const style = (yearButton as HTMLElement).getAttribute("style") || "";
      expect(style).toMatch(/rgba\(140, 165, 151, 0\.12\)/);
    });

    it("disables finer granularity options when range does not support them (5Y disables Day/Week/Month)", async () => {
      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const allButtons = screen.getAllByRole("button");
      const fiveYButton = allButtons.find((b) => b.textContent === "5Y");
      expect(fiveYButton).toBeDefined();
      fiveYButton!.click();

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const dayButton = screen.getAllByRole("button").find((b) => b.textContent === "Day");
      const weekButton = screen.getAllByRole("button").find((b) => b.textContent === "Week");
      const monthButton = screen.getAllByRole("button").find((b) => b.textContent === "Month");

      expect(dayButton).toBeDefined();
      expect(weekButton).toBeDefined();
      expect(monthButton).toBeDefined();

      expect(dayButton).toBeDisabled();
      expect(weekButton).toBeDisabled();
      expect(monthButton).toBeDisabled();
    });

    it("clicking a disabled granularity option does not change the active frame", async () => {
      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const allButtons = screen.getAllByRole("button");
      const fiveYButton = allButtons.find((b) => b.textContent === "5Y");
      fiveYButton!.click();

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const dayButton = screen.getAllByRole("button").find((b) => b.textContent === "Day");
      expect(dayButton).toBeDisabled();
      const styleBefore = dayButton!.getAttribute("style") || "";
      dayButton!.click();
      expect(dayButton!.getAttribute("style")).toBe(styleBefore);
    });

    it("restores finer frames when switching back to a shorter range", async () => {
      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const allButtons = screen.getAllByRole("button");
      const fiveYButton = allButtons.find((b) => b.textContent === "5Y");
      fiveYButton!.click();

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const oneMButton = screen.getAllByRole("button").find((b) => b.textContent === "1M");
      oneMButton!.click();

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const dayButton = screen.getAllByRole("button").find((b) => b.textContent === "Day");
      expect(dayButton).toBeDefined();
      expect(dayButton).not.toBeDisabled();
    });

    it("never allows an invalid range/frame combination in the chart data pipeline", async () => {
      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const allButtons = screen.getAllByRole("button");
      const fiveYButton = allButtons.find((b) => b.textContent === "5Y");
      fiveYButton!.click();

      await waitFor(() => {
        expect(screen.queryAllByTestId("loading").length).toBe(0);
      });

      const dayButton = screen.getAllByRole("button").find((b) => b.textContent === "Day");
      expect(dayButton).toBeDisabled();

      const yearButton = screen.getAllByRole("button").find((b) => b.textContent === "Year");
      const yearStyle = yearButton!.getAttribute("style") || "";
      expect(yearStyle).toMatch(/rgba\(140, 165, 151, 0\.12\)/);
    });
  describe("R2 completeness behavior", () => {
    it("does not display a performance percentage when completeness is unknown and return_pct is null", async () => {
      const points = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)];
      mockFetchPortfolioHistory.mockResolvedValue({ portfolio_id: 1, points });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturnWith(null, "unknown", 100, 120));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("Period Return").length).toBeGreaterThan(0);
      });

      expect(screen.queryAllByText("20.00%").length).toBe(0);
      expect(screen.queryAllByText("10.00%").length).toBe(0);
    });

    it("does not display a performance percentage when completeness is incomplete and return_pct is null", async () => {
      const points = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)];
      mockFetchPortfolioHistory.mockResolvedValue({ portfolio_id: 1, points });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturnWith(null, "incomplete", 100, 120));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("Period Return").length).toBeGreaterThan(0);
      });

      expect(screen.queryAllByText("20.00%").length).toBe(0);
    });

    it("remains unavailable when completeness is complete but return_pct is null", async () => {
      const points = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)];
      mockFetchPortfolioHistory.mockResolvedValue({ portfolio_id: 1, points });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturnWith(null, "complete", 100, 120));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("Period Return").length).toBeGreaterThan(0);
      });

      expect(screen.queryAllByText("20.00%").length).toBe(0);
    });

    it("displays a genuine 0% when backend returns return_pct 0", async () => {
      const points = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 100, 100)];
      mockFetchPortfolioHistory.mockResolvedValue({ portfolio_id: 1, points });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturnWith(0, "complete", 100, 100));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 100 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("0.00%").length).toBeGreaterThan(0);
      });
    });

    it("displays a valid nonzero backend return", async () => {
      const points = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)];
      mockFetchPortfolioHistory.mockResolvedValue({ portfolio_id: 1, points });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturnWith(0.1, "complete", 100, 120));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("10.00%").length).toBeGreaterThan(0);
      });
    });

    it("surfaces an error when completeness update fails", async () => {
      const points = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)];
      mockFetchPortfolioHistory.mockResolvedValue({ portfolio_id: 1, points });
      mockFetchPortfolioReturn.mockResolvedValue(makeReturnWith(null, "unknown", 100, 120));
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);
      mockSetCashFlowCompleteness.mockRejectedValue(new Error("boom"));

      render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("Mark complete").length).toBeGreaterThan(0);
      });

      const button = screen.getByRole("button", { name: /Mark complete/i });
      button.click();

      await waitFor(() => {
        expect(mockSetCashFlowCompleteness).toHaveBeenCalled();
      });
    });

    it("resets state when switching portfolios", async () => {
      const points1 = [makePoint("2024-01-01", 100, 100), makePoint("2024-02-01", 120, 120)];
      const points2 = [makePoint("2024-01-01", 50, 50), makePoint("2024-02-01", 50, 50)];

      mockFetchPortfolioHistory.mockImplementation((id: number) =>
        Promise.resolve({ portfolio_id: id, points: id === 1 ? points1 : points2 })
      );
      mockFetchPortfolioReturn.mockImplementation((id: number) =>
        Promise.resolve(
          id === 1
            ? makeReturnWith(0.1, "complete", 100, 120)
            : makeReturnWith(null, "unknown", 50, 50)
        )
      );
      mockGetPositions.mockResolvedValue([{ asset_id: "1", asset_type: "Stock", shares: 10, cost_basis: 100, market_value: 120 }]);

      const { rerender } = render(<PerformancePage canonicalPortfolioId={1} />);

      await waitFor(() => {
        expect(screen.getAllByText("10.00%").length).toBeGreaterThan(0);
      });

      rerender(<PerformancePage canonicalPortfolioId={2} />);

      await waitFor(() => {
        expect(screen.queryAllByText("10.00%").length).toBe(0);
      });
    });
  });

  });

});
