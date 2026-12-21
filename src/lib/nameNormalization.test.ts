import { describe, it, expect } from "vitest";
import { normalizeDisplayName, formatAssetIdentity } from "@/lib/utils";

describe("canonical name normalization", () => {
  it("normalizes all-caps VOO name to proper casing", () => {
    expect(normalizeDisplayName("VANGUARD S&P 500 ETF")).toBe("Vanguard S&P 500 ETF");
  });

  it("preserves already-normalized names", () => {
    expect(normalizeDisplayName("Vanguard S&P 500 ETF")).toBe("Vanguard S&P 500 ETF");
  });

  it("preserves known uppercase acronyms like ETF", () => {
    expect(normalizeDisplayName("SPDR S&P 500 ETF TRUST")).toBe("SPDR S&P 500 ETF Trust");
  });
});

describe("formatAssetIdentity", () => {
  it("uses normalized canonical name for primary display", () => {
    const identity = formatAssetIdentity({
      ticker: "VOO",
      name: "VANGUARD S&P 500 ETF",
      asset_type: "ETF",
      exchange: "NASDAQ",
    });
    expect(identity.primary).toBe("Vanguard S&P 500 ETF");
    expect(identity.canonicalName).toBe("Vanguard S&P 500 ETF");
  });

  it("passes through already-normalized names", () => {
    const identity = formatAssetIdentity({
      ticker: "VOO",
      name: "Vanguard S&P 500 ETF",
      asset_type: "ETF",
      exchange: "NASDAQ",
    });
    expect(identity.primary).toBe("Vanguard S&P 500 ETF");
  });
});
