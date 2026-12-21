import { describe, it, expect } from "vitest";
import { adaptDashboardResponse } from "./positionService";
import type { DashboardResponse } from "@/api/portfolios";

function makeDashboard(overrides: Partial<DashboardResponse> = {}): DashboardResponse {
    return {
        total_value: null,
        portfolio_value: null,
        cash_balance: null,
        opening_balance: null,
        net_external_capital: null,
        daily_change: null,
        daily_change_percent: null,
        total_pnl: null,
        positions: [],
        ...overrides,
    };
}

function makePosition(overrides: Partial<{
    cost_basis: number;
    market_value: number;
}> = {}) {
    return {
        asset_id: 1,
        symbol: "AAPL",
        name: "Apple Inc.",
        asset_type: "Stock",
        exchange: "NASDAQ",
        shares: 10,
        average_cost: 100,
        cost_basis: 1000,
        current_price: 150,
        source_market_value: 1500,
        market_value: 1500,
        unrealized_pnl: 500,
        allocation_percentage: 100,
        day_change: 0,
        day_change_percent: 0,
        logo_url: null,
        lots: 1,
        source_currency: "USD" as const,
        source_unit: "Standard" as const,
        ...overrides,
    };
}

describe("adaptDashboardResponse", () => {
    it("return percentage uses total_cost_basis as denominator, NOT net_external_capital", () => {
        // Portfolio with holdings worth $6,000, cost basis $5,000, P&L $1,000.
        // net_external_capital = $6,000 (deposits).
        // return% must be 1000/5000 = 20%, NOT 1000/6000 = 16.67%
        const dashboard = makeDashboard({
            total_value: 6000,
            portfolio_value: 6000,
            total_pnl: 1000,
            cash_balance: 0,
            net_external_capital: 6000,
            positions: [makePosition({ cost_basis: 5000, market_value: 6000 })],
        });

        const result = adaptDashboardResponse(dashboard);
        expect(result.totalReturnPercent).toBeCloseTo(20, 6);
        expect(result.investedPrincipal).toBe(5000);
    });

    it("large positive cash does not inflate return percentage", () => {
        // Two portfolios with identical positions and P&L but different cash levels.
        // Portfolio A: cash = 0 (fully invested)
        // Portfolio B: cash = 50000 (mostly idle cash)
        // Total P&L % must be identical because it's based on cost basis, not cash.
        const positions = [makePosition({ cost_basis: 5000, market_value: 6000 })];

        const portfolioA = makeDashboard({
            total_value: 6000,
            portfolio_value: 6000,
            total_pnl: 1000,
            cash_balance: 0,
            net_external_capital: 5000,
            positions,
        });

        const portfolioB = makeDashboard({
            total_value: 6000,
            portfolio_value: 6000,
            total_pnl: 1000,
            cash_balance: 50000,
            net_external_capital: 55000,
            positions,
        });

        const resultA = adaptDashboardResponse(portfolioA);
        const resultB = adaptDashboardResponse(portfolioB);

        expect(resultA.totalReturnPercent).toBeCloseTo(20, 6);
        expect(resultB.totalReturnPercent).toBeCloseTo(20, 6);
        expect(resultA.totalReturnPercent).toBe(resultB.totalReturnPercent);
    });

    it("positive cash must not be used as denominator", () => {
        // cash_balance > 0 but cost_basis is the real invested amount
        // total_pnl = 500, cost_basis = 2000, cash = 500
        // return% = 500/2000 = 25%, NOT 500/500 = 100%
        const dashboard = makeDashboard({
            total_value: 2500,
            portfolio_value: 2500,
            total_pnl: 500,
            cash_balance: 500,
            net_external_capital: 2500,
            positions: [makePosition({ cost_basis: 2000, market_value: 2500 })],
        });

        const result = adaptDashboardResponse(dashboard);
        expect(result.totalReturnPercent).not.toBeCloseTo(100, 1);
        expect(result.totalReturnPercent).toBeCloseTo(25, 6);
    });

    it("negative cash must not be used as denominator", () => {
        // cash_balance < 0 should not affect the denominator
        // total_pnl = 500, cost_basis = 2000, cash = -500
        // return% = 500/2000 = 25%
        const dashboard = makeDashboard({
            total_value: 2500,
            portfolio_value: 2500,
            total_pnl: 500,
            cash_balance: -500,
            net_external_capital: 1500,
            positions: [makePosition({ cost_basis: 2000, market_value: 2500 })],
        });

        const result = adaptDashboardResponse(dashboard);
        expect(result.totalReturnPercent).toBeCloseTo(25, 6);
    });

    it("zero cash balance returns valid percentage based on cost basis", () => {
        // cash_balance = 0 should not cause division by zero
        // total_pnl = 500, cost_basis = 2000
        // return% = 500/2000 = 25%
        const dashboard = makeDashboard({
            total_value: 2500,
            portfolio_value: 2500,
            total_pnl: 500,
            cash_balance: 0,
            net_external_capital: 2000,
            positions: [makePosition({ cost_basis: 2000, market_value: 2500 })],
        });

        const result = adaptDashboardResponse(dashboard);
        expect(result.totalReturnPercent).toBeCloseTo(25, 6);
    });

    it("zero cost basis returns null percentage", () => {
        // No positions: total_cost_basis = 0, return% should be null
        const dashboard = makeDashboard({
            total_value: 5000,
            portfolio_value: 5000,
            total_pnl: 0,
            cash_balance: 5000,
            net_external_capital: 5000,
            positions: [],
        });

        const result = adaptDashboardResponse(dashboard);
        expect(result.totalReturnPercent).toBeNull();
    });

    it("total_pnl = realized + unrealized invariant holds", () => {
        // total_pnl = realized_pnl + (total_value - total_cost_basis)
        // In the dashboard response, total_pnl is pre-computed by backend
        // This test verifies the adapter doesn't break the invariant
        const totalValue = 120114.13;
        const totalCostBasis = 94932.0;
        const totalPnl = totalValue - totalCostBasis; // no realized pnl in this example

        const dashboard = makeDashboard({
            total_value: totalValue,
            portfolio_value: totalValue,
            total_pnl: totalPnl,
            cash_balance: -89864.0,
            net_external_capital: 5068.0,
            positions: [makePosition({ cost_basis: totalCostBasis, market_value: totalValue })],
        });

        const result = adaptDashboardResponse(dashboard);
        const expectedPct = (totalPnl / totalCostBasis) * 100;
        expect(result.totalReturnPercent).toBeCloseTo(expectedPct, 2);
    });
});
