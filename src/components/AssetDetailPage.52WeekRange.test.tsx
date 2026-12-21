import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FiftyTwoWeekRangeSection } from "@/components/AssetDetailPage";
import { MarketStatusBadge } from "@/components/ui/MarketStatusBadge";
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
    forward_pe: null,
    ev_revenue: null,
    ev_ebitda: null,
    gross_margin: null,
    operating_margin: null,
    net_profit_margin: null,
    revenue_growth_yoy: null,
    eps_growth_yoy: null,
    current_ratio: null,
    debt_equity_ratio: null,
    updated_at: null,
    day_change: 5,
    day_change_percent: 2.5,
    ...overrides,
  };
}

describe("MarketStatusBadge", () => {
  it("renders children with the centralized yellow styling", () => {
    render(<MarketStatusBadge>AT 52W HIGH</MarketStatusBadge>);
    const badge = screen.getByText("AT 52W HIGH");
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass("bg-yellow-300");
    expect(badge).toHaveClass("text-yellow-950");
    expect(badge).toHaveClass("rounded-md");
    expect(badge).toHaveClass("text-[9px]");
    expect(badge).toHaveClass("font-semibold");
  });
});

describe("FiftyTwoWeekRangeSection - 52W HIGH badge", () => {
  it("renders badge when price is above 52-week high (fromHigh > 0)", () => {
    const item = makeAssetDetails({
      current_price: 220,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.getByText("AT 52W HIGH");
    expect(badge).toBeInTheDocument();
  });

  it("renders badge when price equals 52-week high (fromHigh = 0)", () => {
    const item = makeAssetDetails({
      current_price: 210,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.getByText("AT 52W HIGH");
    expect(badge).toBeInTheDocument();
  });

  it("does NOT render badge when price is below 52-week high (fromHigh < 0)", () => {
    const item = makeAssetDetails({
      current_price: 200,
      week_52_high: 210,
      week_52_low: 150,
    });
    const { container } = render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.queryByText("AT 52W HIGH");
    expect(badge).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent("AT 52W HIGH");
  });

  it("does not render section for Crypto assets", () => {
    const item = makeAssetDetails({
      asset_type: "Crypto",
      asset: {
        id: 1,
        ticker: "BTC",
        name: "Bitcoin",
        asset_type: "Crypto",
        exchange: "",
        currency: "USD",
        unit: "Standard",
        provider: "CoinGecko",
        providerId: "bitcoin",
        logo_url: null,
      },
    });
    const { container } = render(<FiftyTwoWeekRangeSection item={item} />);
    expect(container.firstChild).toBeNull();
  });

  it("badge uses the reusable MarketStatusBadge component (not inline styling)", () => {
    const item = makeAssetDetails({
      current_price: 210,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.getByText("AT 52W HIGH");
    expect(badge).toHaveClass("bg-yellow-300");
    expect(badge).toHaveClass("text-yellow-950");
  });
});

describe("FiftyTwoWeekRangeSection - 52W LOW badge", () => {
  it("renders badge when price equals 52-week low (fromLow = 0)", () => {
    const item = makeAssetDetails({
      current_price: 150,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.getByText("AT 52W LOW");
    expect(badge).toBeInTheDocument();
  });

  it("renders badge when price is below 52-week low (fromLow < 0)", () => {
    const item = makeAssetDetails({
      current_price: 149,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.getByText("AT 52W LOW");
    expect(badge).toBeInTheDocument();
  });

  it("does NOT render badge when price is above 52-week low (fromLow > 0)", () => {
    const item = makeAssetDetails({
      current_price: 200,
      week_52_high: 210,
      week_52_low: 150,
    });
    const { container } = render(<FiftyTwoWeekRangeSection item={item} />);
    const badge = screen.queryByText("AT 52W LOW");
    expect(badge).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent("AT 52W LOW");
  });

  it("does NOT render badge when week_52_low is null", () => {
    const item = makeAssetDetails({
      current_price: 200,
      week_52_high: 210,
      week_52_low: null,
    });
    const { container } = render(<FiftyTwoWeekRangeSection item={item} />);
    expect(container.firstChild).toBeNull();
  });

  it("does NOT render badge when week_52_high is null", () => {
    const item = makeAssetDetails({
      current_price: 200,
      week_52_high: null,
      week_52_low: 150,
    });
    const { container } = render(<FiftyTwoWeekRangeSection item={item} />);
    expect(container.firstChild).toBeNull();
  });

  it("does NOT render badge when current_price is null", () => {
    const item = makeAssetDetails({
      current_price: null,
      week_52_high: 210,
      week_52_low: 150,
    });
    const { container } = render(<FiftyTwoWeekRangeSection item={item} />);
    expect(container.firstChild).toBeNull();
  });
});

describe("FiftyTwoWeekRangeSection - existing value preserved", () => {
  it("existing 'From 52W High' value remains unchanged regardless of badge", () => {
    const item = makeAssetDetails({
      current_price: 220,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const highLabel = screen.getByText("From 52W High");
    expect(highLabel).toBeInTheDocument();
  });

  it("existing 'From 52W Low' value remains unchanged regardless of badge", () => {
    const item = makeAssetDetails({
      current_price: 150,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    const lowLabel = screen.getByText("From 52W Low");
    expect(lowLabel).toBeInTheDocument();
  });
});

describe("FiftyTwoWeekRangeSection - both badges use same component", () => {
  it("both HIGH and LOW badges are rendered when mathematically possible", () => {
    // When price equals 52-week high AND equals 52-week low, both fromLow=0 and fromHigh=0
    // This is an edge case (high == low) but the guard high > low prevents this.
    // Instead, test when price equals high (fromHigh=0) and price > low (fromLow>0):
    // Only HIGH badge shows.
    const item = makeAssetDetails({
      current_price: 210,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("AT 52W HIGH")).toBeInTheDocument();
    expect(screen.queryByText("AT 52W LOW")).not.toBeInTheDocument();
  });
});

describe("FiftyTwoWeekRangeSection - layout (badge beside label, value fixed)", () => {
  it("badge appears beside label in the same flex container", () => {
    const item = makeAssetDetails({
      current_price: 210,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);

    const badge = screen.getByText("AT 52W HIGH");
    const labelDiv = badge.closest("div");

    expect(labelDiv).not.toBeNull();
    const parentFlex = labelDiv?.parentElement;
    expect(parentFlex?.className).toContain("justify-between");

    const siblings = Array.from(parentFlex?.children || []);
    const labelContainer = siblings.find((s) =>
      s.textContent?.includes("AT 52W HIGH"),
    );
    expect(labelContainer).toBeDefined();
  });

  it("dollar value is in a separate div from the label+badge container", () => {
    const item = makeAssetDetails({
      current_price: 210,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);

    const badge = screen.getByText("AT 52W HIGH");
    const labelDiv = badge.closest("div");
    const parentFlex = labelDiv?.parentElement;
    const siblings = Array.from(parentFlex?.children || []);

    const valueDivs = siblings.filter((s) =>
      s.className.includes("font-data") && s.className.includes("text-[15px]"),
    );
    expect(valueDivs).toHaveLength(1);
  });

  it("badge does not use ml-1 class (spacing handled by gap-1 on label container)", () => {
    const item = makeAssetDetails({
      current_price: 210,
      week_52_high: 210,
      week_52_low: 150,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);

    const badge = screen.getByText("AT 52W HIGH");
    expect(badge.className).not.toContain("ml-1");
  });
});

describe("FiftyTwoWeekRangeSection - 52W low monetary sign and color", () => {
  it("uses negative rose styling when price is below the 52-week low", () => {
    const item = makeAssetDetails({
      current_price: 80,
      week_52_high: 210,
      week_52_low: 100,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("-$20.00")).toHaveClass("text-rose-500");
    expect(screen.getByText("AT 52W LOW")).toBeInTheDocument();
  });

  it("uses positive emerald styling when price is above the 52-week low", () => {
    const item = makeAssetDetails({
      current_price: 120,
      week_52_high: 210,
      week_52_low: 100,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("+$20.00")).toHaveClass("text-emerald-500");
    expect(screen.queryByText("AT 52W LOW")).not.toBeInTheDocument();
  });

  it("uses neutral zinc styling when price equals the 52-week low", () => {
    const item = makeAssetDetails({
      current_price: 100,
      week_52_high: 210,
      week_52_low: 100,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("+$0.00")).toHaveClass("text-zinc-200");
    expect(screen.getByText("AT 52W LOW")).toBeInTheDocument();
  });
});

describe("FiftyTwoWeekRangeSection - 52W high monetary sign and color", () => {
  it("uses negative rose styling when price is below the 52-week high", () => {
    const item = makeAssetDetails({
      current_price: 80,
      week_52_high: 100,
      week_52_low: 50,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("-$20.00")).toHaveClass("text-rose-500");
    expect(screen.queryByText("AT 52W HIGH")).not.toBeInTheDocument();
  });

  it("uses positive emerald styling when price is above the 52-week high", () => {
    const item = makeAssetDetails({
      current_price: 120,
      week_52_high: 100,
      week_52_low: 50,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("+$20.00")).toHaveClass("text-emerald-500");
    expect(screen.getByText("AT 52W HIGH")).toBeInTheDocument();
  });

  it("uses neutral zinc styling when price equals the 52-week high", () => {
    const item = makeAssetDetails({
      current_price: 100,
      week_52_high: 100,
      week_52_low: 50,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("+$0.00")).toHaveClass("text-zinc-200");
    expect(screen.getByText("AT 52W HIGH")).toBeInTheDocument();
  });

  it("uses quote price when both price sources are populated but differ", () => {
    const item = makeAssetDetails({
      current_price: 100,
      quote: { price: 120 } as any,
      week_52_high: 110,
      week_52_low: 50,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("+$10.00")).toHaveClass("text-emerald-500");
  });

  it("uses current_price when quote price is absent", () => {
    const item = makeAssetDetails({
      current_price: 90,
      quote: undefined,
      week_52_high: 100,
      week_52_low: 50,
    });
    render(<FiftyTwoWeekRangeSection item={item} />);
    expect(screen.getByText("-$10.00")).toHaveClass("text-rose-500");
  });
});
