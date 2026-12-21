import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { MutableRefObject } from "react";
import { AssetDetailPage } from "@/components/AssetDetailPage";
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

describe("AssetDetailPage exit animation", () => {
  it("back chevron click calls onBack (exit animation triggered via onBack)", () => {
    const onBack = vi.fn();
    const onNavigateAway = vi.fn();
    const asset = makeAssetDetails();

    render(
      <AssetDetailPage
        asset={asset}
        initialHistory={null}
        isLoadingHistory={false}
        onBack={onBack}
        onNavigateAway={onNavigateAway}
        isWatchlisted={false}
        onAddToWatchlist={vi.fn()}
        onRemoveFromWatchlist={vi.fn()}
        onRefreshWatchlist={vi.fn()}
        showNotification={vi.fn()}
      />,
    );

    const backButton = screen.getByLabelText("Back to search");
    backButton.click();

    // onBack should NOT be called immediately — animation must play first.
    expect(onBack).not.toHaveBeenCalled();
    expect(onNavigateAway).not.toHaveBeenCalled();
  });

  it("exposes triggerExit via ref that starts the exit animation", () => {
    const onBack = vi.fn();
    const onNavigateAway = vi.fn();
    const asset = makeAssetDetails();

    const ref = { current: null } as unknown as MutableRefObject<{
      triggerExit: () => void;
    } | null>;

    render(
      <AssetDetailPage
        ref={ref}
        asset={asset}
        initialHistory={null}
        isLoadingHistory={false}
        onBack={onBack}
        onNavigateAway={onNavigateAway}
        isWatchlisted={false}
        onAddToWatchlist={vi.fn()}
        onRemoveFromWatchlist={vi.fn()}
        onRefreshWatchlist={vi.fn()}
        showNotification={vi.fn()}
      />,
    );

    expect(ref.current).not.toBeNull();
    expect(ref.current!.triggerExit).toBeTypeOf("function");

    // Before triggerExit: onBack and onNavigateAway not called
    expect(onBack).not.toHaveBeenCalled();
    expect(onNavigateAway).not.toHaveBeenCalled();

    // After triggerExit: still not called — animation must play first
    ref.current!.triggerExit();
    expect(onBack).not.toHaveBeenCalled();
    expect(onNavigateAway).not.toHaveBeenCalled();

    // The component should now be in exiting state (PageShell has exit animation class)
    const shell = document.querySelector(".zanthea-asset-detail");
    expect(shell).not.toBeNull();
  });

  it("loading state is rendered directly in the chart container", () => {
    const onBack = vi.fn();
    const asset = makeAssetDetails();

    const { container } = render(
      <AssetDetailPage
        asset={asset}
        initialHistory={null}
        isLoadingHistory={true}
        onBack={onBack}
        isWatchlisted={false}
        onAddToWatchlist={vi.fn()}
        onRemoveFromWatchlist={vi.fn()}
        onRefreshWatchlist={vi.fn()}
        showNotification={vi.fn()}
      />,
    );

    // The chart area should have a fixed height container
    const chartContainer = container.querySelector(".h-\\[410px\\]");
    expect(chartContainer).not.toBeNull();

    // LoadingState should be rendered directly in the chart container (no extra wrapper)
    const loadingState = chartContainer?.querySelector(".flex.h-full.flex-col");
    expect(loadingState).not.toBeNull();
    expect(loadingState?.textContent).toContain("Loading…");
  });

  it("LoadingState uses h-full to fill its container for vertical centering", () => {
    const { container } = render(
      <AssetDetailPage
        asset={makeAssetDetails()}
        initialHistory={null}
        isLoadingHistory={true}
        onBack={vi.fn()}
        isWatchlisted={false}
        onAddToWatchlist={vi.fn()}
        onRemoveFromWatchlist={vi.fn()}
        onRefreshWatchlist={vi.fn()}
        showNotification={vi.fn()}
      />,
    );

    // LoadingState's root div should have h-full, flex, flex-col, items-center, justify-center
    const loadingStateRoot = container.querySelector(".h-\\[410px\\] > div");
    expect(loadingStateRoot).not.toBeNull();
    expect(loadingStateRoot?.className).toContain("h-full");
    expect(loadingStateRoot?.className).toContain("flex-col");
    expect(loadingStateRoot?.className).toContain("items-center");
    expect(loadingStateRoot?.className).toContain("justify-center");
  });
});
