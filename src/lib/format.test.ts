import { describe, it, expect } from "vitest";
import {
  formatAccountingMoney,
  formatMarketMoney,
  formatTransactionMoney,
  formatAdaptiveMarketPrice,
  formatCurrency,
  formatPrice,
  formatAdaptivePrice,
  formatPercent,
  formatVolume,
  formatExactVolume,
  normalizeMoneyValue,
  minorDigitsFor,
} from "./format";

describe("minorDigitsFor", () => {
  it("returns correct minor digits for major currencies", () => {
    expect(minorDigitsFor("USD")).toBe(2);
    expect(minorDigitsFor("EUR")).toBe(2);
    expect(minorDigitsFor("GBP")).toBe(2);
    expect(minorDigitsFor("NOK")).toBe(2);
    expect(minorDigitsFor("CHF")).toBe(2);
  });

  it("returns 0 for zero-decimal currencies", () => {
    expect(minorDigitsFor("JPY")).toBe(0);
    expect(minorDigitsFor("KRW")).toBe(0);
    expect(minorDigitsFor("VND")).toBe(0);
    expect(minorDigitsFor("LBP")).toBe(0);
  });

  it("returns 0 for GBX (pence)", () => {
    expect(minorDigitsFor("GBX")).toBe(0);
  });

  it("returns 2 for null currency (safe default)", () => {
    expect(minorDigitsFor(null)).toBe(2);
  });

  it("returns 2 for Unknown currency (safe default)", () => {
    expect(minorDigitsFor("Unknown")).toBe(2);
  });

  it("returns 2 for unrecognized string codes (safe default)", () => {
    expect(minorDigitsFor("BOGUS" as never)).toBe(2);
  });

  it("returns 3 for high-precision currencies", () => {
    expect(minorDigitsFor("KWD")).toBe(3);
    expect(minorDigitsFor("BHD")).toBe(3);
    expect(minorDigitsFor("JOD")).toBe(3);
  });
});

describe("normalizeMoneyValue", () => {
  it("passes through Standard unit unchanged", () => {
    expect(normalizeMoneyValue({ value: 123.45, currency: "USD", unit: "Standard" })).toBe(123.45);
  });

  it("divides by 100 for Minor unit with 2-digit currency", () => {
    expect(normalizeMoneyValue({ value: 3591, currency: "GBP", unit: "Minor" })).toBe(35.91);
  });

  it("divides by 100 for Minor unit with EUR", () => {
    expect(normalizeMoneyValue({ value: 1234, currency: "EUR", unit: "Minor" })).toBe(12.34);
  });

  it("does not divide for Minor unit with zero-decimal currency (GBX)", () => {
    expect(normalizeMoneyValue({ value: 2554, currency: "GBX", unit: "Minor" })).toBe(2554);
  });

  it("does not divide for Minor unit with JPY", () => {
    expect(normalizeMoneyValue({ value: 100, currency: "JPY", unit: "Minor" })).toBe(100);
  });

  it("handles negative values in Minor unit", () => {
    expect(normalizeMoneyValue({ value: -3591, currency: "GBP", unit: "Minor" })).toBe(-35.91);
  });

  it("handles null currency by defaulting to 2 digits", () => {
    expect(normalizeMoneyValue({ value: 1234, currency: null, unit: "Minor" })).toBe(12.34);
  });

  it("handles Unknown currency by defaulting to 2 digits", () => {
    expect(normalizeMoneyValue({ value: 1234, currency: "Unknown", unit: "Minor" })).toBe(12.34);
  });
});

describe("formatAccountingMoney", () => {
  it("formats USD with symbol", () => {
    expect(formatAccountingMoney(1234.56)).toBe("$1,234.56");
  });

  it("always uses dollar symbol regardless of input", () => {
    expect(formatAccountingMoney(0)).toBe("$0.00");
  });

  it("handles negative values with minus sign", () => {
    const result = formatAccountingMoney(-1234.56);
    expect(result).toContain("1,234.56");
    expect(result).toContain("-");
  });

  it("handles custom decimals", () => {
    expect(formatAccountingMoney(1234.5678, { decimals: 4 })).toBe("$1,234.5678");
  });

  it("handles sign display always", () => {
    expect(formatAccountingMoney(1234.56, { sign: "always" })).toBe("+$1,234.56");
  });

  it("handles sign display never", () => {
    expect(formatAccountingMoney(-1234.56, { sign: "never" })).toBe("$1,234.56");
  });

  it("handles compact notation", () => {
    expect(formatAccountingMoney(1500000, { compact: true })).toBe("$1.50M");
  });

  it("handles NaN", () => {
    expect(formatAccountingMoney(NaN)).toBe("NaN");
  });

  it("handles Infinity", () => {
    expect(formatAccountingMoney(Infinity)).toBe("Infinity");
  });

  it("normalizes -0 to 0", () => {
    expect(formatAccountingMoney(-0)).toBe("$0.00");
  });
});

describe("formatMarketMoney", () => {
  it("formats USD with dollar symbol", () => {
    expect(formatMarketMoney(1234.56, "USD", "Standard")).toBe("$1,234.56");
  });

  it("formats EUR with euro symbol", () => {
    expect(formatMarketMoney(1234.56, "EUR", "Standard")).toBe("€1,234.56");
  });

  it("formats GBP with pound symbol", () => {
    expect(formatMarketMoney(1234.56, "GBP", "Standard")).toBe("£1,234.56");
  });

  it("formats JPY with yen symbol and zero decimals", () => {
    expect(formatMarketMoney(1234, "JPY", "Standard")).toBe("¥1,234");
  });

  it("formats NOK with currency code in en-US locale", () => {
    expect(formatMarketMoney(425.5, "NOK", "Standard").replace(/\s/g, " ")).toBe("NOK 425.50");
  });

  it("divides GBP Minor by 100 to get pounds", () => {
    expect(formatMarketMoney(3591, "GBP", "Minor")).toBe("£35.91");
  });

  it("divides EUR Minor by 100", () => {
    expect(formatMarketMoney(1234, "EUR", "Minor")).toBe("€12.34");
  });

  it("does not divide GBX Minor (pence shown as-is)", () => {
    expect(formatMarketMoney(2554, "GBX", "Minor").replace(/\s/g, " ")).toBe("GBX 2,554");
  });

  it("returns — for null value", () => {
    expect(formatMarketMoney(null, "USD", "Standard")).toBe("—");
  });

  it("returns — for undefined value", () => {
    expect(formatMarketMoney(undefined, "USD", "Standard")).toBe("—");
  });

  it("returns plain number for null currency (no $ symbol)", () => {
    const result = formatMarketMoney(1234.56, null, "Standard");
    expect(result).toBe("1,234.56");
    expect(result).not.toContain("$");
  });

  it("returns plain number for Unknown currency (no $ symbol)", () => {
    const result = formatMarketMoney(1234.56, "Unknown", "Standard");
    expect(result).not.toContain("$");
  });

  it("handles negative values", () => {
    expect(formatMarketMoney(-1234.56, "USD", "Standard")).toBe("-$1,234.56");
  });

  it("handles sign always for positive", () => {
    expect(formatMarketMoney(1234.56, "USD", "Standard", { sign: "always" })).toBe("+$1,234.56");
  });

  it("handles NaN", () => {
    expect(formatMarketMoney(NaN, "USD", "Standard")).toBe("NaN");
  });

  it("handles Infinity", () => {
    expect(formatMarketMoney(Infinity, "USD", "Standard")).toBe("Infinity");
  });

  it("handles compact notation", () => {
    expect(formatMarketMoney(1500000, "USD", "Standard", { compact: true })).toBe("$1.50M");
  });
});

describe("formatTransactionMoney", () => {
  it("formats transaction amounts like market money", () => {
    expect(formatTransactionMoney(1234.56, "USD", "Standard")).toBe("$1,234.56");
  });

  it("formats EUR transaction", () => {
    expect(formatTransactionMoney(99.99, "EUR", "Standard")).toBe("€99.99");
  });

  it("handles Minor unit", () => {
    expect(formatTransactionMoney(3591, "GBP", "Minor")).toBe("£35.91");
  });

  it("returns — for null", () => {
    expect(formatTransactionMoney(null, "USD", "Standard")).toBe("—");
  });

  it("does not use $ for null currency", () => {
    const result = formatTransactionMoney(1234.56, null, "Standard");
    expect(result).not.toContain("$");
  });
});

describe("formatAdaptiveMarketPrice", () => {
  it("formats large values with 2 decimals", () => {
    expect(formatAdaptiveMarketPrice(1234.56, "USD", "Standard")).toBe("$1,234.56");
  });

  it("formats small values with more decimals", () => {
    const result = formatAdaptiveMarketPrice(0.05, "USD", "Standard");
    expect(result).toContain("0.05");
  });

  it("formats very small values with up to 10 decimals", () => {
    const result = formatAdaptiveMarketPrice(0.00001, "USD", "Standard");
    expect(result).toContain("0.00001");
  });

  it("handles Minor unit for GBP", () => {
    expect(formatAdaptiveMarketPrice(3591, "GBP", "Minor")).toBe("£35.91");
  });

  it("returns — for null", () => {
    expect(formatAdaptiveMarketPrice(null, "USD", "Standard")).toBe("—");
  });

  it("handles sign always", () => {
    expect(formatAdaptiveMarketPrice(-1234.56, "USD", "Standard", { sign: "always" })).toBe("-$1,234.56");
  });
});

describe("formatCurrency (backward compat)", () => {
  it("still formats as USD", () => {
    expect(formatCurrency(1234.56)).toBe("$1,234.56");
  });

  it("still supports options", () => {
    expect(formatCurrency(1234.56, { sign: "always" })).toBe("+$1,234.56");
  });

  it("still supports compact", () => {
    expect(formatCurrency(1500000, { compact: true })).toBe("$1.50M");
  });
});

describe("formatPrice (backward compat)", () => {
  it("formats USD price", () => {
    expect(formatPrice(1234.56)).toBe("$1,234.56");
  });

  it("returns — for null", () => {
    expect(formatPrice(null)).toBe("—");
  });

  it("returns — for undefined", () => {
    expect(formatPrice(undefined)).toBe("—");
  });
});

describe("formatAdaptivePrice (backward compat)", () => {
  it("formats as USD adaptive price", () => {
    expect(formatAdaptivePrice(1234.56)).toBe("$1,234.56");
  });

  it("returns — for null", () => {
    expect(formatAdaptivePrice(null)).toBe("—");
  });
});

describe("formatPercent (unchanged)", () => {
  it("formats percentage", () => {
    expect(formatPercent(12.34)).toBe("12.34%");
  });

  it("formats with sign always", () => {
    expect(formatPercent(12.34, { sign: "always" })).toBe("+12.34%");
  });

  it("formats negative", () => {
    expect(formatPercent(-12.34, { sign: "always" })).toBe("-12.34%");
  });
});

describe("formatVolume", () => {
  it("formats share volume as plain number when volumeCurrency is null", () => {
    const result = formatVolume(5000000, null, "Standard", { compact: true });
    expect(result).not.toContain("$");
    expect(result).toBe("5M");
  });

  it("formats monetary volume as currency when volumeCurrency is set", () => {
    const result = formatVolume(5000000, "USD", "Standard", { compact: true });
    expect(result).toContain("$");
  });

  it("returns — for null", () => {
    expect(formatVolume(null, null, "Standard")).toBe("—");
  });

  it("returns — for zero", () => {
    expect(formatVolume(0, null, "Standard")).toBe("—");
  });
});

describe("formatExactVolume", () => {
  it("formats large crypto volume with thousands separators, no abbreviation", () => {
    const result = formatExactVolume(34127483921);
    expect(result).toBe("34,127,483,921");
    expect(result).not.toContain("B");
    expect(result).not.toContain("M");
    expect(result).not.toContain("K");
    expect(result).not.toContain("$");
  });

  it("formats smaller volumes with thousands separators", () => {
    expect(formatExactVolume(5000000)).toBe("5,000,000");
  });

  it("formats volumes under 1000 without separators", () => {
    expect(formatExactVolume(999)).toBe("999");
  });

  it("formats volumes over 1 trillion", () => {
    expect(formatExactVolume(1234567890123)).toBe("1,234,567,890,123");
  });

  it("returns — for null", () => {
    expect(formatExactVolume(null)).toBe("—");
  });

  it("returns — for zero", () => {
    expect(formatExactVolume(0)).toBe("—");
  });

  it("returns — for negative", () => {
    expect(formatExactVolume(-100)).toBe("—");
  });
});
