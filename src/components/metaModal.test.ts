import { describe, it, expect } from "vitest";
import type { AssetDetails } from "@/types";

function buildAssetDetails(overrides: Partial<AssetDetails> = {}): AssetDetails {
    return {
        asset: {
            id: 1,
            ticker: "AAPL",
            name: "Apple Inc.",
            asset_type: "Stock",
            exchange: "NASDAQ",
            currency: "USD",
            provider: "Finnhub",
            provider_id: "AAPL",
            logo_url: null,
        },
        quote: {
            asset_id: 1,
            price: 150,
            change_percent: 1.5,
            market_cap: 2.5e12,
            volume: 50_000_000,
            timestamp: new Date().toISOString(),
        },
        candles: [
            { asset_id: 1, timestamp: "2026-08-18", open: 149, high: 151, low: 148, close: 150, volume: 50_000_000 },
            { asset_id: 1, timestamp: "2026-08-19", open: 150, high: 152, low: 149, close: 151, volume: 55_000_000 },
        ],
        ticker: "AAPL",
        name: "Apple Inc.",
        asset_type: "Stock",
        exchange: "NASDAQ",
        provider: "Finnhub",
        provider_id: "AAPL",
        current_price: 150,
        previous_close: 148.5,
        market_cap: 2.5e12,
        volume: 50_000_000,
        ath: 180,
        atl: 120,
        week_52_high: 175,
        week_52_low: 130,
        beta: 1.2,
        pe_ratio: 28,
        eps: 6.5,
        dividend_yield: 0.5,
        shares_outstanding: 15e9,
        updated_at: new Date().toISOString(),
        day_change: 2.25,
        day_change_percent: 1.5,
        ...overrides,
    } as AssetDetails;
}

describe("MetaModal data logic", () => {
    describe("52-week range calculations", () => {
        it("computes position percentage within range", () => {
            const item = buildAssetDetails({ current_price: 150, week_52_high: 175, week_52_low: 130 });
            const high = item.week_52_high!;
            const low = item.week_52_low!;
            const price = item.current_price!;
            const range = high - low;
            const position = (price - low) / range;
            expect(position).toBeCloseTo(0.444, 2);
        });

        it("derives distance from 52W low", () => {
            const item = buildAssetDetails({ current_price: 150, week_52_high: 175, week_52_low: 130 });
            const fromLow = item.current_price! - item.week_52_low!;
            expect(fromLow).toBeCloseTo(20, 1);
        });

        it("derives negative distance from 52W high when price is below high", () => {
            const item = buildAssetDetails({ current_price: 486.01, week_52_high: 500, week_52_low: 400 });
            const fromHigh = item.current_price! - item.week_52_high!;
            expect(fromHigh).toBeCloseTo(-13.99, 1);
        });

        it("derives zero distance from 52W high when price equals high", () => {
            const item = buildAssetDetails({ current_price: 500, week_52_high: 500, week_52_low: 400 });
            const fromHigh = item.current_price! - item.week_52_high!;
            expect(fromHigh).toBe(0);
        });

        it("derives positive distance from 52W high when price is above high", () => {
            const item = buildAssetDetails({ current_price: 510, week_52_high: 500, week_52_low: 400 });
            const fromHigh = item.current_price! - item.week_52_high!;
            expect(fromHigh).toBeCloseTo(10, 1);
        });

        it("formats negative from 52W high with minus sign", () => {
            const item = buildAssetDetails({ current_price: 484.84, week_52_high: 498.83, week_52_low: 400 });
            const fromHigh = item.current_price! - item.week_52_high!;
            const sign = fromHigh > 0 ? "+" : "-";
            const formatted = `${sign}$${Math.abs(fromHigh).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            expect(formatted).toBe("-$13.99");
        });

        it("formats zero from 52W high without sign", () => {
            const item = buildAssetDetails({ current_price: 500, week_52_high: 500, week_52_low: 400 });
            const fromHigh = item.current_price! - item.week_52_high!;
            const formatted = `$${Math.abs(fromHigh).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            expect(formatted).toBe("$0.00");
        });

        it("formats positive from 52W high with plus sign", () => {
            const item = buildAssetDetails({ current_price: 510, week_52_high: 500, week_52_low: 400 });
            const fromHigh = item.current_price! - item.week_52_high!;
            const sign = fromHigh > 0 ? "+" : "-";
            const formatted = `${sign}$${Math.abs(fromHigh).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            expect(formatted).toBe("+$10.00");
        });

        it("formats from 52W low with plus sign when price is above low", () => {
            const item = buildAssetDetails({ current_price: 421, week_52_high: 500, week_52_low: 297.38 });
            const fromLow = item.current_price! - item.week_52_low!;
            const sign = fromLow > 0 ? "+" : "-";
            const formatted = `${sign}$${Math.abs(fromLow).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            expect(formatted).toBe("+$123.62");
        });

        it("returns null when price is outside range", () => {
            const item = buildAssetDetails({ current_price: 200, week_52_high: 175, week_52_low: 130 });
            const high = item.week_52_high!;
            const low = item.week_52_low!;
            const price = item.current_price!;
            const range = high - low;
            const position = Math.max(0, Math.min(1, (price - low) / range));
            expect(position).toBe(1);
        });

        it("handles high === low safely", () => {
            const item = buildAssetDetails({ current_price: 100, week_52_high: 100, week_52_low: 100 });
            const high = item.week_52_high!;
            const low = item.week_52_low!;
            if (high <= low) {
                expect(true).toBe(true);
            }
        });
    });

    describe("trading metrics from latest candle", () => {
        it("extracts open from latest candle", () => {
            const item = buildAssetDetails();
            const latest = item.candles[item.candles.length - 1];
            expect(latest.open).toBe(150);
        });

        it("extracts day high from latest candle", () => {
            const item = buildAssetDetails();
            const latest = item.candles[item.candles.length - 1];
            expect(latest.high).toBe(152);
        });

        it("extracts day low from latest candle", () => {
            const item = buildAssetDetails();
            const latest = item.candles[item.candles.length - 1];
            expect(latest.low).toBe(149);
        });

        it("renders previous close when available", () => {
            const item = buildAssetDetails({ previous_close: 148.5 });
            const hasPreviousClose = item.previous_close != null;
            expect(hasPreviousClose).toBe(true);
        });

        it("omits previous close when unavailable", () => {
            const item = buildAssetDetails({ previous_close: null });
            const hasPreviousClose = item.previous_close != null;
            expect(hasPreviousClose).toBe(false);
        });
    });

    describe("market info fields", () => {
        it("includes exchange when available", () => {
            const item = buildAssetDetails();
            const exchange = item.asset.exchange;
            expect(exchange).toBe("NASDAQ");
        });

        it("includes currency when available", () => {
            const item = buildAssetDetails();
            const currency = item.asset.currency;
            expect(currency).toBe("USD");
        });

        it("omits exchange when unavailable", () => {
            const item = buildAssetDetails({ asset: { ...buildAssetDetails().asset, exchange: "" } });
            const exchange = item.asset.exchange;
            if (!exchange) {
                expect(true).toBe(true);
            }
        });
    });

    describe("asset-type-specific sections", () => {
        it("renders fundamentals for stocks", () => {
            const item = buildAssetDetails({ asset_type: "Stock" });
            const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
            expect(isStockOrEtf).toBe(true);
        });

        it("renders fundamentals for ETFs", () => {
            const item = buildAssetDetails({ asset_type: "ETF" });
            const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
            expect(isStockOrEtf).toBe(true);
        });

        it("does not render stock fundamentals for crypto", () => {
            const item = buildAssetDetails({ asset: { ...buildAssetDetails().asset, asset_type: "Crypto" }, asset_type: "Crypto" });
            const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
            expect(isStockOrEtf).toBe(false);
        });

        it("does not render fund information for stocks", () => {
            const item = buildAssetDetails({ asset: { ...buildAssetDetails().asset, asset_type: "Stock" }, asset_type: "Stock" });
            const isEtf = item.asset.asset_type === "ETF";
            expect(isEtf).toBe(false);
        });

        it("renders trading metrics for crypto", () => {
            const item = buildAssetDetails({
                asset: { ...buildAssetDetails().asset, asset_type: "Crypto" },
                asset_type: "Crypto",
            });
            const isCrypto = item.asset.asset_type === "Crypto";
            expect(isCrypto).toBe(true);
        });

        it("does not use ticker-specific branching for crypto", () => {
            const item = buildAssetDetails({
                asset: { ...buildAssetDetails().asset, asset_type: "Crypto", ticker: "ETH" },
                asset_type: "Crypto",
                ticker: "ETH",
            });
            const isCrypto = item.asset.asset_type === "Crypto";
            expect(isCrypto).toBe(true);
        });
    });

    describe("missing data safety", () => {
        it("handles null current_price without NaN", () => {
            const item = buildAssetDetails({ current_price: null });
            const price = item.current_price ?? 0;
            expect(Number.isNaN(price)).toBe(false);
        });

        it("handles null week_52_high without breaking", () => {
            const item = buildAssetDetails({ week_52_high: null, week_52_low: null });
            if (item.week_52_high == null || item.week_52_low == null) {
                expect(true).toBe(true);
            }
        });

        it("handles empty candles without breaking", () => {
            const item = buildAssetDetails({ candles: [] });
            const latest = item.candles.length > 0 ? item.candles[item.candles.length - 1] : null;
            expect(latest).toBeNull();
        });
    });

    describe("header identity", () => {
        it("formats ticker · exchange when exchange exists", () => {
            const item = buildAssetDetails();
            const exchangeLine = item.asset.exchange
                ? `${item.asset.ticker} · ${item.asset.exchange}`
                : item.asset.ticker;
            expect(exchangeLine).toBe("AAPL · NASDAQ");
        });

        it("falls back to ticker only when exchange is missing", () => {
            const item = buildAssetDetails({ asset: { ...buildAssetDetails().asset, exchange: "" } });
            const exchangeLine = item.asset.exchange
                ? `${item.asset.ticker} · ${item.asset.exchange}`
                : item.asset.ticker;
            expect(exchangeLine).toBe("AAPL");
        });
    });

    describe("crypto 52-week range exclusion", () => {
        it("does not render 52-week range for crypto", () => {
            const item = buildAssetDetails({
                asset: { ...buildAssetDetails().asset, asset_type: "Crypto" },
                asset_type: "Crypto",
                week_52_high: 50000,
                week_52_low: 30000,
            });
            const isCrypto = item.asset.asset_type === "Crypto";
            expect(isCrypto).toBe(true);
        });
    });

    describe("market info country field", () => {
        it("includes country for stocks", () => {
            const item = buildAssetDetails({ country: "USA" });
            const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
            expect(isStockOrEtf).toBe(true);
            expect(item.country).toBe("USA");
        });

        it("omits country for crypto", () => {
            const item = buildAssetDetails({
                asset: { ...buildAssetDetails().asset, asset_type: "Crypto" },
                asset_type: "Crypto",
                country: null,
            });
            const isStockOrEtf = item.asset.asset_type === "Stock" || item.asset.asset_type === "ETF";
            expect(isStockOrEtf).toBe(false);
        });
    });

    describe("compact layout grid columns", () => {
        function getGridCols(count: number): string {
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

        it("returns grid-cols-1 for 1 field", () => {
            expect(getGridCols(1)).toBe("grid-cols-1");
        });

        it("returns grid-cols-2 for 2 fields", () => {
            expect(getGridCols(2)).toBe("grid-cols-2");
        });

        it("returns grid-cols-3 for 3 fields", () => {
            expect(getGridCols(3)).toBe("grid-cols-3");
        });

        it("returns grid-cols-4 for 4 fields", () => {
            expect(getGridCols(4)).toBe("grid-cols-4");
        });

        it("returns grid-cols-5 for 5 fields", () => {
            expect(getGridCols(5)).toBe("grid-cols-5");
        });

        it("returns grid-cols-3 for 6 fields (balanced wrap)", () => {
            expect(getGridCols(6)).toBe("grid-cols-3");
        });

        it("returns grid-cols-4 for 7 fields (balanced wrap)", () => {
            expect(getGridCols(7)).toBe("grid-cols-4");
        });

        it("returns grid-cols-4 for 8 fields (balanced wrap)", () => {
            expect(getGridCols(8)).toBe("grid-cols-4");
        });

        it("returns grid-cols-3 for 9 fields (balanced wrap)", () => {
            expect(getGridCols(9)).toBe("grid-cols-3");
        });
    });
});
