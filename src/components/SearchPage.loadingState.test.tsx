import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SearchPage } from "@/components/SearchPage";
import type { SearchableAsset } from "@/types";

// Mock matchMedia which SearchPage uses for reduced-motion check
window.matchMedia = window.matchMedia || ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
})) as any;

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

const mockResults: SearchableAsset[] = [mockAssetA, mockAssetB, mockAssetC];

// Mutable lock state that tests can control
const mockLockState = {
    assetLoading: false,
    loadingAssetKey: null as string | null,
};

vi.mock("@/context/AssetLoadingLockContext", () => ({
    useAssetLoadingLock: () => mockLockState,
}));

vi.mock("@/context/ProfileContext", () => ({
    useProfile: () => ({ profile: null }),
}));

vi.mock("@/components/AssetLogo", () => ({
    AssetLogo: () => null,
}));

vi.mock("@/components/shared/LoadingState", () => ({
    LoadingState: () => <div data-testid="loading-state" />,
}));

vi.mock("@/components/shared/ZantheaContextMenu", () => ({
    ZantheaContextMenu: () => null,
}));

vi.mock("@/components/shared/ZantheaTooltip", () => ({
    ZantheaTooltip: () => null,
}));

vi.mock("@/components/shared/PageShell", () => ({
    PageShell: ({ children }: { children: React.ReactNode }) => <div data-testid="page-shell">{children}</div>,
}));

vi.mock("@/components/Scroll", () => ({
    default: ({ children }: { children: React.ReactNode }) => <div data-testid="scroll">{children}</div>,
}));

vi.mock("@/components/OverlayScroll", () => ({
    default: ({ children }: { children: React.ReactNode }) => <div data-testid="scroll">{children}</div>,
}));

vi.mock("@/hooks/useAssetSearch", () => ({
    useAssetSearch: () => ({
        query: "test",
        setQuery: vi.fn(),
        isLoading: false,
        loadingIdentity: null,
        error: null,
        filteredResults: mockResults,
        activeIndex: 0,
        confirmedIndex: 0,
        searchVersion: 0,
        handleRowClick: vi.fn(),
        handleKeyDown: vi.fn(),
        submit: vi.fn(),
        clear: vi.fn(),
        inputRef: null,
        activeType: "All",
        setActiveType: vi.fn(),
    }),
}));

vi.mock("@/lib/utils", () => {
    const actual = {
        getAssetIdentityKey: (asset: any) => `${asset.provider || ""}:${asset.providerId || asset.provider_id || ""}:${asset.ticker || ""}:${asset.assetType || asset.asset_type || asset.type || ""}`,
        formatAssetIdentity: (asset: any) => ({
            primary: asset.ticker,
            secondary: asset.name,
            assetType: asset.type,
            exchange: asset.exchange,
        }),
    };
    return {
        ...actual,
        getAssetTypeIndicatorColor: () => "border-blue-500",
        getAssetTypeHoverClasses: () => "hover:bg-white/[0.04]",
        getAssetTypeSelectedClasses: () => "bg-blue-500",
        getAssetTypeColorHex: () => "#3b82f6",
        TYPE_COLORS: {},
        SELECTOR_TRIGGER_ACTIVE_CLASS: "",
        SELECTOR_CHEVRON_OPEN_CLASS: "",
        SELECTOR_CHEVRON_CLOSED_CLASS: "",
    };
});

const getIdentityKey = (asset: SearchableAsset) =>
    `${asset.provider}:${asset.providerId}:${asset.ticker}:${asset.type}`;

describe("SearchPage result loading state scoping", () => {
    beforeEach(() => {
        mockLockState.assetLoading = false;
        mockLockState.loadingAssetKey = null;
    });

    it("dims ONLY the selected asset while loading", () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = getIdentityKey(mockAssetA);

        const { container } = render(
            <SearchPage
                onSelectAsset={vi.fn()}
                onOpenAssetMeta={vi.fn()}
            />,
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

    it("does NOT dim other results when a different asset is loading", () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = getIdentityKey(mockAssetB);

        const { container } = render(
            <SearchPage
                onSelectAsset={vi.fn()}
                onOpenAssetMeta={vi.fn()}
            />,
        );

        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));

        const assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));
        const assetCButton = buttons.find((b) => b.textContent?.includes("MSFT"));

        expect(assetBButton?.className).toContain("opacity-70");
        expect(assetAButton?.className).not.toContain("opacity-70");
        expect(assetCButton?.className).not.toContain("opacity-70");
    });

    it("clears opacity on all assets after loading completes", () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = getIdentityKey(mockAssetA);

        const { container } = render(
            <SearchPage
                onSelectAsset={vi.fn()}
                onOpenAssetMeta={vi.fn()}
            />,
        );

        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        const assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        expect(assetAButton?.className).toContain("opacity-70");

        // Simulate loading completion
        mockLockState.assetLoading = false;
        mockLockState.loadingAssetKey = null;

        // Re-render to pick up the updated lock state
        const { container: container2 } = render(
            <SearchPage
                onSelectAsset={vi.fn()}
                onOpenAssetMeta={vi.fn()}
            />,
        );

        const buttons2 = Array.from(container2.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        const assetAButton2 = buttons2.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton2 = buttons2.find((b) => b.textContent?.includes("AAPL"));
        const assetCButton2 = buttons2.find((b) => b.textContent?.includes("MSFT"));

        expect(assetAButton2?.className).not.toContain("opacity-70");
        expect(assetBButton2?.className).not.toContain("opacity-70");
        expect(assetCButton2?.className).not.toContain("opacity-70");
    });

    it("does NOT disable non-loading buttons (only the loading button disabled logic)", () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = getIdentityKey(mockAssetA);

        const { container } = render(
            <SearchPage
                onSelectAsset={vi.fn()}
                onOpenAssetMeta={vi.fn()}
            />,
        );

        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button.flex.w-full.items-center"));
        const assetAButton = buttons.find((b) => b.textContent?.includes("NVDA"));
        const assetBButton = buttons.find((b) => b.textContent?.includes("AAPL"));

        // Loading asset should NOT be disabled (its onClick should work)
        expect(assetAButton?.disabled).toBe(false);

        // Other assets SHOULD be disabled while one is loading
        expect(assetBButton?.disabled).toBe(true);
    });
});
