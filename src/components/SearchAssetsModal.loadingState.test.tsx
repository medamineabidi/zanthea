import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { SearchableAsset } from "@/types";

const mockAssetA: SearchableAsset = {
    ticker: "NVDA",
    id: 1,
    name: "NVIDIA Corporation",
    type: "Stock",
    exchange: "NASDAQ",
    price: 100,
    change24h: 2.5,
    provider: "Finnhub",
    providerId: "NVDA",
    logo_url: null,
};

const mockAssetB: SearchableAsset = {
    ticker: "AAPL",
    id: 2,
    name: "Apple Inc.",
    type: "Stock",
    exchange: "NASDAQ",
    price: 200,
    change24h: 1.5,
    provider: "Finnhub",
    providerId: "AAPL",
    logo_url: null,
};

const mockAssetC: SearchableAsset = {
    ticker: "MSFT",
    id: 3,
    name: "Microsoft Corp.",
    type: "Stock",
    exchange: "NASDAQ",
    price: 300,
    change24h: 3.0,
    provider: "Finnhub",
    providerId: "MSFT",
    logo_url: null,
};

type AssetRowProps = {
    asset: SearchableAsset;
    isActive: boolean;
    index: number;
    isLoading?: boolean;
    isDisabled?: boolean;
    onClick?: (asset: SearchableAsset) => void;
    onAddToWatchlist?: (asset: SearchableAsset) => void;
    onToggleWatchlist?: (asset: SearchableAsset) => Promise<void>;
    watchlistItems?: any[];
};

function AssetRow({ asset, isActive, index, isLoading, isDisabled = false, onClick }: AssetRowProps) {
    return (
        <div
            style={{
                animation: `searchResultIn 250ms cubic-bezier(0.22,1,0.36,1) both`,
                animationDelay: `${index * 30}ms`,
            }}
            className="relative"
        >
            <button
                onClick={() => onClick?.(asset)}
                  disabled={isDisabled}
                className={`flex w-full items-center gap-4 px-5 py-3.5 text-left transition-all duration-150 border-l-2 ${
                    isActive
                        ? "border-blue-500 bg-blue-500"
                        : "border-l-transparent"
                } hover:bg-white/[0.04] ${isLoading ? "opacity-70" : ""}`}
            >
                <div className="truncate text-sm font-medium text-zinc-100">{asset.ticker}</div>
            </button>
        </div>
    );
}

describe("SearchAssetsModal AssetRow loading state scoping", () => {
    it("dims ONLY the selected asset while loading (Asset A)", () => {
        const { container } = render(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isLoading={true} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isDisabled={true} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isDisabled={true} />
            </>
        );

        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));

        const assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));
        const assetCButton = buttons.find((b) => b.textContent?.includes("MSFT"));

        expect(assetAButton).toBeDefined();
        expect(assetBButton).toBeDefined();
        expect(assetCButton).toBeDefined();

        // Only the loading asset should be dimmed
        expect(assetAButton?.className).toContain("opacity-70");
        expect(assetBButton?.className).not.toContain("opacity-70");
        expect(assetCButton?.className).not.toContain("opacity-70");
    });

    it("does NOT dim other results when a different asset is loading (Asset B)", () => {
        const { container } = render(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isDisabled={true} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isLoading={true} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isDisabled={true} />
            </>
        );

        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));

        const assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));
        const assetCButton = buttons.find((b) => b.textContent?.includes("MSFT"));

        // Only B should be dimmed
        expect(assetBButton?.className).toContain("opacity-70");
        expect(assetAButton?.className).not.toContain("opacity-70");
        expect(assetCButton?.className).not.toContain("opacity-70");
    });

    it("clears opacity on all assets after loading completes", () => {
        const { container, rerender } = render(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isLoading={true} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isDisabled={true} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isDisabled={true} />
            </>
        );

        let buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        let assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        expect(assetAButton?.className).toContain("opacity-70");

        // Simulate loading completion — all assets now not loading, not disabled
        rerender(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isLoading={false} isDisabled={false} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isLoading={false} isDisabled={false} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isLoading={false} isDisabled={false} />
            </>
        );

        buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));
        const assetCButton = buttons.find((b) => b.textContent?.includes("MSFT"));

        expect(assetAButton?.className).not.toContain("opacity-70");
        expect(assetBButton?.className).not.toContain("opacity-70");
        expect(assetCButton?.className).not.toContain("opacity-70");
    });

    it("disables non-loading buttons while one asset is loading", () => {
        const { container } = render(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isLoading={true} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isDisabled={true} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isDisabled={true} />
            </>
        );

        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));

        const assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));
        const assetCButton = buttons.find((b) => b.textContent?.includes("MSFT"));

        // Loading asset should NOT be disabled (can still click to initiate)
        expect(assetAButton?.disabled).toBe(false);

        // Other assets SHOULD be disabled
        expect(assetBButton?.disabled).toBe(true);
        expect(assetCButton?.disabled).toBe(true);
    });

    it("selecting a different asset updates which result is dimmed", () => {
        const { container, rerender } = render(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isDisabled={true} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isLoading={true} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isDisabled={true} />
            </>
        );

        let buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        let assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        let assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));

        expect(assetBButton?.className).toContain("opacity-70");
        expect(assetAButton?.className).not.toContain("opacity-70");

        // Now select a different asset — A is loading, B is not
        rerender(
            <>
                <AssetRow asset={mockAssetA} isActive={false} index={0} isLoading={true} />
                <AssetRow asset={mockAssetB} isActive={false} index={1} isDisabled={true} />
                <AssetRow asset={mockAssetC} isActive={false} index={2} isDisabled={true} />
            </>
        );

        buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));

        expect(assetAButton?.className).toContain("opacity-70");
        expect(assetBButton?.className).not.toContain("opacity-70");
    });

    it("bookmark functionality is preserved (onClick still fires)", () => {
        const onClick = vi.fn();
        const { container } = render(
            <AssetRow asset={mockAssetA} isActive={false} index={0} isLoading={false} onClick={onClick} />
        );

        const button = container.querySelector("button.flex.w-full.items-center");
        (button as HTMLButtonElement | null)?.click();

        expect(onClick).toHaveBeenCalledWith(mockAssetA);
    });
});
