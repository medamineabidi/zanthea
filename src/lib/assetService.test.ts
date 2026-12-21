import { describe, it, expect, vi, beforeEach } from "vitest";
import { getAssetDetails, clearPendingRequests, clearAssetDetailsCache } from "./assetService";

vi.mock("@/api/assets", () => ({
  getAssetDetails: vi.fn(),
}));

import { getAssetDetails as apiGetAssetDetails } from "@/api/assets";

describe("getAssetDetails deduplication", () => {
  beforeEach(() => {
    clearPendingRequests();
    clearAssetDetailsCache();
    vi.clearAllMocks();
  });

  it("shares one network request for identical concurrent calls", async () => {
    let resolveFn: (v: any) => void;
    const pending = new Promise((res) => { resolveFn = res; });
    (apiGetAssetDetails as any).mockReturnValue(pending);

    const p1 = getAssetDetails("AAPL", 1, "1M", "P", "PID", "Stock");
    const p2 = getAssetDetails("AAPL", 1, "1M", "P", "PID", "Stock");

    expect(apiGetAssetDetails).toHaveBeenCalledTimes(1);

    resolveFn!({ asset: { id: 1, symbol: "AAPL", name: "Apple", asset_type: "Stock", exchange: "NASDAQ", currency: "USD", provider: "P", provider_id: "PID", logo_url: null }, quote: null, candles: [], ath: null, atl: null, week_52_high: null, week_52_low: null, pe_ratio: null, beta: null, ipo_date: null, sector: null, industry: null, country: null, currency: "USD", unit: "Standard", volume_currency: null, fdv: null, circulating_supply: null, market_cap_rank: null, total_supply: null, max_supply: null, genesis_date: null, categories: [], hashing_algorithm: null, previous_close: null, eps: null, dividend_yield: null, shares_outstanding: null, forward_pe: null, ev_revenue: null, ev_ebitda: null, gross_margin: null, operating_margin: null, net_profit_margin: null, revenue_growth_yoy: null, eps_growth_yoy: null, current_ratio: null, debt_equity_ratio: null, performance_1w: null, performance_1m: null, performance_3m: null, performance_6m: null, performance_ytd: null, performance_1y: null });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).not.toBeNull();
    expect(r2).not.toBeNull();
  });

  it("removes pending entry after failure so subsequent requests work", async () => {
    (apiGetAssetDetails as any).mockRejectedValueOnce(new Error("boom"));
    await expect(getAssetDetails("AAPL", 1, "1M", "P", "PID", "Stock")).resolves.toBeNull();

    (apiGetAssetDetails as any).mockResolvedValueOnce({ asset: { id: 1, symbol: "AAPL", name: "Apple", asset_type: "Stock", exchange: "NASDAQ", currency: "USD", provider: "P", provider_id: "PID", logo_url: null }, quote: null, candles: [], ath: null, atl: null, week_52_high: null, week_52_low: null, pe_ratio: null, beta: null, ipo_date: null, sector: null, industry: null, country: null, currency: "USD", unit: "Standard", volume_currency: null, fdv: null, circulating_supply: null, market_cap_rank: null, total_supply: null, max_supply: null, genesis_date: null, categories: [], hashing_algorithm: null, previous_close: null, eps: null, dividend_yield: null, shares_outstanding: null, forward_pe: null, ev_revenue: null, ev_ebitda: null, gross_margin: null, operating_margin: null, net_profit_margin: null, revenue_growth_yoy: null, eps_growth_yoy: null, current_ratio: null, debt_equity_ratio: null, performance_1w: null, performance_1m: null, performance_3m: null, performance_6m: null, performance_ytd: null, performance_1y: null });

    const r = await getAssetDetails("AAPL", 1, "1M", "P", "PID", "Stock");
    expect(r).not.toBeNull();
    expect(apiGetAssetDetails).toHaveBeenCalledTimes(2);
  });
});
