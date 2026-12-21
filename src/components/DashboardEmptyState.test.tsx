import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { DashboardEmptyState } from "@/components/DashboardEmptyState";
import { searchAssets } from "@/api/assets";

vi.mock("@/api/assets", () => ({
    searchAssets: vi.fn(),
    getAssetCatalog: vi.fn(),
    fetchAssetLookup: vi.fn(),
    fetchProviderStatus: vi.fn(),
}));

vi.mock("@/components/AssetLogo", () => ({
    AssetLogo: ({ asset, size }: { asset: { ticker: string; asset_type?: string }; size?: number }) => (
        <div data-testid="asset-logo" data-ticker={asset.ticker} data-asset-type={asset.asset_type} data-size={size}>
            logo
        </div>
    ),
}));

const DEFAULT_PROPS = {
    userName: "Tester",
    onAddPosition: vi.fn(),
    onSearchTicker: vi.fn(),
    onImportCsv: vi.fn(),
    onAddSuggested: vi.fn(),
    onInfoModalOpen: vi.fn(),
};

describe("DashboardEmptyState header", () => {
    it("renders the Z mark with the same transform as the populated Dashboard header", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);

        const zMark = screen.getByText("Z");
        const style = window.getComputedStyle(zMark);

        expect(style.transform).toBe("scaleX(1.08) translateY(3px)");
        expect(style.transformOrigin).toBe("left center");
    });

    it("renders the date and greeting in the header", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);

        expect(screen.getByText(/Good (morning|afternoon|evening)/i)).toBeTruthy();
    });

    it("renders the FAQ button when onInfoModalOpen is provided", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);
        const faqButton = screen.getByRole("button", { name: "FAQ" });
        expect(faqButton).toBeTruthy();
    });

    it("renders the empty-state subtitle text", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);

        expect(
            screen.getByText("Nothing here yet. Add your first position and the rest will fill in."),
        ).toBeTruthy();
    });

    it("does not render FAQ button when onInfoModalOpen is not provided", () => {
        const { onInfoModalOpen, ...propsWithoutInfo } = DEFAULT_PROPS;
        void onInfoModalOpen;
        render(<DashboardEmptyState {...propsWithoutInfo} />);

        expect(screen.queryByRole("button", { name: "FAQ" })).toBeNull();
    });
});

describe("DashboardEmptyState starter assets", () => {
    it("renders AssetLogo for each starter asset with ticker, name, and type", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);

        const logos = screen.getAllByTestId("asset-logo");
        expect(logos).toHaveLength(5);

        const tickers = logos.map((el) => el.getAttribute("data-ticker"));
        expect(tickers).toEqual(["AAPL", "MSFT", "QQQ", "BTC", "GLD"]);
    });

    it("does not perform per-ticker searchAssets calls for logos", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);

        expect(searchAssets).not.toHaveBeenCalled();
    });

    it("passes correct asset_type for each starter asset", () => {
        render(<DashboardEmptyState {...DEFAULT_PROPS} />);

        const logos = screen.getAllByTestId("asset-logo");
        const assetTypes = logos.map((el) => el.getAttribute("data-asset-type"));
        expect(assetTypes).toEqual(["Stock", "Stock", "ETF", "Crypto", "ETF"]);
    });
});
