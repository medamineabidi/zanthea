import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MarketSnapshotSection, FinancialHealthSection } from "@/components/AssetDetailPage";
import type { AssetDetails } from "@/types";

function makeAssetDetails(overrides: Partial<AssetDetails> = {}): AssetDetails {
  return {
    asset: {
      id: 1,
      ticker: "AAPL",
      name: "Apple Inc.",
      asset_type: "Stock",
      exchange: "NASDAQ",
      currency: "USD",
      unit: "Standard",
      provider: "Finnhub",
      providerId: "AAPL",
      logo_url: null,
    },
    quote: undefined,
    candles: [],
    ticker: "AAPL",
    name: "Apple Inc.",
    asset_type: "Stock",
    exchange: "NASDAQ",
    currency: "USD",
    price_currency: "USD",
    unit: "Standard",
    volume_currency: null,
    market_cap_currency: null,
    current_price: 200,
    previous_close: 195,
    market_cap: 3000000000,
    volume: 1000000,
    ath: null,
    atl: null,
    week_52_high: 210,
    week_52_low: 150,
    beta: 1.2,
    pe_ratio: 25,
    eps: 5,
    dividend_yield: 0.5,
    shares_outstanding: 15,
    forward_pe: 26.5,
    ev_revenue: 7.2,
    ev_ebitda: 15.3,
    gross_margin: 46.68,
    operating_margin: 29.15,
    net_profit_margin: 25.3,
    revenue_growth_yoy: 8.42,
    eps_growth_yoy: 11.5,
    current_ratio: 1.08,
    debt_equity_ratio: 0.75,
    updated_at: null,
    day_change: 5,
    day_change_percent: 2.5,
    ...overrides,
  };
}

describe("MarketSnapshotSection", () => {
  it("renders Market & Fundamentals section with P/E Ratio", () => {
    const item = makeAssetDetails();
    render(<MarketSnapshotSection item={item} />);
    expect(screen.getByText("Market & Fundamentals")).toBeInTheDocument();
    expect(screen.getByText("P/E Ratio")).toBeInTheDocument();
  });

  it("does NOT render Beta in Market & Fundamentals", () => {
    const item = makeAssetDetails();
    render(<MarketSnapshotSection item={item} />);
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });

  it("does NOT render Current Ratio in Market & Fundamentals", () => {
    const item = makeAssetDetails();
    render(<MarketSnapshotSection item={item} />);
    expect(screen.queryByText("Current Ratio")).not.toBeInTheDocument();
  });

  it("does NOT render Debt/Equity in Market & Fundamentals", () => {
    const item = makeAssetDetails();
    render(<MarketSnapshotSection item={item} />);
    expect(screen.queryByText("Debt/Equity Ratio")).not.toBeInTheDocument();
  });

  it("renders 12 fundamentals + Market Cap in Market & Fundamentals", () => {
    const item = makeAssetDetails();
    render(<MarketSnapshotSection item={item} />);
    expect(screen.getByText("Market Cap")).toBeInTheDocument();
    expect(screen.getByText("P/E Ratio")).toBeInTheDocument();
    expect(screen.getByText("Forward P/E")).toBeInTheDocument();
    expect(screen.getByText("EPS")).toBeInTheDocument();
    expect(screen.getByText("Dividend Yield")).toBeInTheDocument();
    expect(screen.getByText("Shares Outstanding")).toBeInTheDocument();
    expect(screen.getByText("EV/Revenue")).toBeInTheDocument();
    expect(screen.getByText("EV/EBITDA")).toBeInTheDocument();
    expect(screen.getByText("Gross Margin")).toBeInTheDocument();
    expect(screen.getByText("Operating Margin")).toBeInTheDocument();
    expect(screen.getByText("Net Profit Margin")).toBeInTheDocument();
    expect(screen.getByText("Revenue Growth (YoY)")).toBeInTheDocument();
    expect(screen.getByText("EPS Growth (YoY)")).toBeInTheDocument();
  });

  it("renders Market Overview for Crypto assets (not Market & Fundamentals)", () => {
    const item = makeAssetDetails({ asset: { ...makeAssetDetails().asset, asset_type: "Crypto" } });
    render(<MarketSnapshotSection item={item} />);
    expect(screen.getByText("Market Overview")).toBeInTheDocument();
    expect(screen.queryByText("Market & Fundamentals")).not.toBeInTheDocument();
  });
});

describe("FinancialHealthSection", () => {
  it("renders Financial Health & Risk section heading", () => {
    const item = makeAssetDetails();
    render(<FinancialHealthSection item={item} />);
    expect(screen.getByText("Financial Health & Risk")).toBeInTheDocument();
  });

  it("renders Beta in Financial Health & Risk", () => {
    const item = makeAssetDetails();
    render(<FinancialHealthSection item={item} />);
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("renders Current Ratio in Financial Health & Risk", () => {
    const item = makeAssetDetails();
    render(<FinancialHealthSection item={item} />);
    expect(screen.getByText("Current Ratio")).toBeInTheDocument();
  });

  it("renders Debt/Equity Ratio in Financial Health & Risk", () => {
    const item = makeAssetDetails();
    render(<FinancialHealthSection item={item} />);
    expect(screen.getByText("Debt/Equity Ratio")).toBeInTheDocument();
  });

  it("renders exactly 3 metrics in Financial Health & Risk", () => {
    const item = makeAssetDetails();
    const { container } = render(<FinancialHealthSection item={item} />);
    const grid = container.querySelector(".grid");
    expect(grid).not.toBeNull();
    expect(grid?.children.length).toBe(3);
  });

  it("returns null for non-Stock/ETF assets", () => {
    const item = makeAssetDetails({ asset: { ...makeAssetDetails().asset, asset_type: "Crypto" } });
    const { container } = render(<FinancialHealthSection item={item} />);
    expect(container.firstChild).toBeNull();
  });

  it("does not render Beta in section when beta is null", () => {
    const item = makeAssetDetails({ beta: null });
    render(<FinancialHealthSection item={item} />);
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
    expect(screen.getByText("Current Ratio")).toBeInTheDocument();
    expect(screen.getByText("Debt/Equity Ratio")).toBeInTheDocument();
  });

  it("renders Beta when beta is zero", () => {
    const item = makeAssetDetails({ beta: 0 });
    render(<FinancialHealthSection item={item} />);
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByText("0.00")).toBeInTheDocument();
  });
});
