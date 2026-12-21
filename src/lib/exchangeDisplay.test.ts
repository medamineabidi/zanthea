import { describe, it, expect } from "vitest";
import { formatExchangeName } from "@/lib/utils";

describe("formatExchangeName", () => {
  it("preserves already-presentable values like NASDAQ", () => {
    expect(formatExchangeName("NASDAQ")).toBe("NASDAQ");
  });

  it("preserves NYSE", () => {
    expect(formatExchangeName("NYSE")).toBe("NYSE");
  });

  it("preserves LSE", () => {
    expect(formatExchangeName("LSE")).toBe("LSE");
  });

  it("preserves Xetra", () => {
    expect(formatExchangeName("Xetra")).toBe("Xetra");
  });

  it("normalizes NASDAQ NMS variants to NASDAQ", () => {
    expect(formatExchangeName("NASDAQ NMS")).toBe("NASDAQ");
    expect(formatExchangeName("NASDAQ NMS - GLOBAL MARKET")).toBe("NASDAQ");
    expect(formatExchangeName("NASDAQ NMS - GLOBAL SELECT MARKET")).toBe("NASDAQ");
  });

  it("normalizes XNAS to NASDAQ", () => {
    expect(formatExchangeName("XNAS")).toBe("NASDAQ");
  });

  it("normalizes NEW YORK STOCK EXCHANGE, INC. to NYSE", () => {
    expect(formatExchangeName("NEW YORK STOCK EXCHANGE, INC.")).toBe("NYSE");
  });

  it("normalizes NEW YORK STOCK EXCHANGE to NYSE", () => {
    expect(formatExchangeName("NEW YORK STOCK EXCHANGE")).toBe("NYSE");
  });

  it("normalizes XNYS to NYSE", () => {
    expect(formatExchangeName("XNYS")).toBe("NYSE");
  });

  it("normalizes NYSE ARCA to NYSE Arca", () => {
    expect(formatExchangeName("NYSE ARCA")).toBe("NYSE Arca");
    expect(formatExchangeName("NYSEARCA")).toBe("NYSE Arca");
    expect(formatExchangeName("ARCA")).toBe("NYSE Arca");
  });

  it("normalizes LONDON STOCK EXCHANGE to London Stock Exchange", () => {
    expect(formatExchangeName("LONDON STOCK EXCHANGE")).toBe("London Stock Exchange");
  });

  it("normalizes MIC codes for London to LSE", () => {
    expect(formatExchangeName("XLON")).toBe("LSE");
  });

  it("normalizes OSLO BORS ASA to Oslo Børs", () => {
    expect(formatExchangeName("OSLO BORS ASA")).toBe("Oslo Børs");
    expect(formatExchangeName("OSLO BORSE")).toBe("Oslo Børs");
    expect(formatExchangeName("XOSL")).toBe("Oslo Børs");
  });

  it("normalizes Euronext exchanges", () => {
    expect(formatExchangeName("EURONEXT AMSTERDAM")).toBe("Euronext Amsterdam");
    expect(formatExchangeName("EURONEXT PARIS")).toBe("Euronext Paris");
    expect(formatExchangeName("EURONEXT LISBON")).toBe("Euronext Lisbon");
    expect(formatExchangeName("EURONEXT BRUSSELS")).toBe("Euronext Brussels");
    expect(formatExchangeName("EURONEXT DUBLIN")).toBe("Euronext Dublin");
    expect(formatExchangeName("XAMS")).toBe("Euronext Amsterdam");
    expect(formatExchangeName("PARIS")).toBe("Euronext Paris");
  });

  it("normalizes Frankfurt exchange", () => {
    expect(formatExchangeName("FRANKFURT")).toBe("Frankfurt");
    expect(formatExchangeName("DEUTSCHE BOERSE")).toBe("Frankfurt");
    expect(formatExchangeName("XETRA")).toBe("Xetra");
    expect(formatExchangeName("XETR")).toBe("Xetra");
  });

  it("normalizes Tokyo Stock Exchange", () => {
    expect(formatExchangeName("TOKYO STOCK EXCHANGE")).toBe("Tokyo Stock Exchange");
  });

  it("normalizes Nordics", () => {
    expect(formatExchangeName("COPENHAGEN")).toBe("Copenhagen");
    expect(formatExchangeName("STOCKHOLM")).toBe("Stockholm");
    expect(formatExchangeName("STOCKHOLMS BÖRSA")).toBe("Stockholm");
  });

  it("preserves crypto identifiers unchanged", () => {
    expect(formatExchangeName("CCCAGG")).toBe("CCCAGG");
    expect(formatExchangeName("COINCAP")).toBe("CoinCap");
  });

  it("handles EODHD short codes", () => {
    expect(formatExchangeName("OL")).toBe("OL");
    expect(formatExchangeName("AS")).toBe("AS");
    expect(formatExchangeName("PA")).toBe("Paris");
    expect(formatExchangeName("US")).toBe("US");
  });

  it("returns null for empty or whitespace-only input", () => {
    expect(formatExchangeName("")).toBeNull();
    expect(formatExchangeName("   ")).toBeNull();
    expect(formatExchangeName(null)).toBeNull();
    expect(formatExchangeName(undefined)).toBeNull();
  });

  it("falls back to trimmed input for unknown exchanges without title-casing", () => {
    const result = formatExchangeName("SOME FUTURE EXCHANGE");
    expect(result).toBe("SOME FUTURE EXCHANGE");
  });

  it("is idempotent for already-formatted values", () => {
    expect(formatExchangeName("NASDAQ")).toBe("NASDAQ");
    expect(formatExchangeName("NYSE Arca")).toBe("NYSE Arca");
    expect(formatExchangeName("Xetra")).toBe("Xetra");
  });
});
