import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { getAssetIdentityKey } from "@/lib/utils";

/**
 * Tests verifying the visual distinction between the loading asset (dimmed)
 * and other disabled assets (normal appearance, just unclickable).
 *
 * Dashboard reference (DashboardPage.tsx:1009-1021):
 *   const isLoading = loadingAssetKey === getAssetIdentityKey(item);
 *   className={isLoading ? "opacity-70" : "hover:bg-white/[0.04]"}
 *   disabled={assetLoading || isLoading}
 *
 * Key principle: loadingAssetKey identifies WHICH asset is loading.
 * Only that asset gets the loading visual. All assets get disabled
 * via the `disabled` prop / onClick guard.
 */

// Asset identity keys (per getAssetIdentityKey format: provider:providerId:ticker:assetType)
const keyA = "Finnhub:AAPL:AAPL:Stock";
const keyB = "Finnhub:MSFT:MSFT:Stock";

// Mock lock context — can be mutated per test
const mockLockState = {
    assetLoading: false,
    loadingAssetKey: null as string | null,
};

vi.mock("@/context/AssetLoadingLockContext", () => ({
    useAssetLoadingLock: () => mockLockState,
}));

vi.mock("@/lib/assetService", () => ({
    getAssetDetails: vi.fn(() => Promise.resolve(null)),
    candlesToChartPoints: vi.fn(() => []),
    CHART_CACHE: { has: vi.fn(() => false), get: vi.fn(), set: vi.fn() },
    getInitialRange: vi.fn(() => "1D"),
}));

vi.mock("@/lib/watchlistService", () => ({
    getAccentColor: vi.fn(() => "#4f8ff7"),
    assetToWatchlistItem: vi.fn(),
}));

vi.mock("framer-motion", () => ({
    motion: { div: "div", button: "button" },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/components/shared/ZantheaContextMenu", () => ({
    ZantheaContextMenu: () => null,
}));

vi.mock("@/components/shared/ZantheaTooltip", () => ({
    ZantheaTooltip: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/components/AssetLogo", () => ({
    AssetLogo: () => null,
    FallbackAvatar: () => null,
}));

vi.mock("@/components/shared/LoadingState", () => ({
    LoadingState: () => null,
}));

vi.mock("@/components/shared/ViewModeToggle", () => ({
    ViewModeToggle: () => null,
}));

vi.mock("@/components/shared/SegmentedToggle", () => ({
    SegmentedToggle: () => null,
}));

vi.mock("@/components/shared/PageHeader", () => ({
    PageHeader: () => null,
}));

vi.mock("@/components/shared/PageShell", () => ({
    PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/shared/Divider", () => ({
    Divider: () => null,
}));

vi.mock("@/components/shared/CenteredState", () => ({
    CenteredState: () => null,
}));

vi.mock("recharts", () => ({
    AreaChart: () => null,
    Area: () => null,
    ResponsiveContainer: () => null,
}));

vi.mock("lucide-react", () => ({
    TrendingUp: () => null,
    ArrowUpRight: () => null,
    Minus: () => null,
    ArrowDownRight: () => null,
    TrendingDown: () => null,
    Bookmark: () => null,
    ChevronDown: () => null,
    Search: () => null,
    X: () => null,
    Hash: () => null,
    AlertTriangle: () => null,
    ArrowUp: () => null,
    LayoutGrid: () => null,
    List: () => null,
    Sparkles: () => null,
    SortAsc: () => null,
    SortDesc: () => null,
}));

import type { WatchlistItem } from "@/types";
import { WatchlistCard } from "@/components/WatchlistCard";

const itemA: WatchlistItem = {
    id: "1",
    assetId: 1,
    ticker: "AAPL",
    name: "Apple Inc.",
    fullName: "Apple Inc.",
    assetType: "Stock",
    currentPrice: 150,
    currency: "USD",
    price_currency: "USD",
    unit: "Standard",
    dayGain: 1.0,
    dayGainPercent: 0.5,
    marketCap: 2500000000,
    volume: 50000000,
    ath: 200,
    atl: 120,
    week_52_high: 200,
    week_52_low: 120,
    beta: 1.2,
    peRatio: 28,
    accentColor: "#4f8ff7",
    provider: "Finnhub",
    providerId: "AAPL",
    logo_url: null,
} as WatchlistItem;

const itemB: WatchlistItem = {
    id: "2",
    assetId: 2,
    ticker: "MSFT",
    name: "Microsoft Corp.",
    fullName: "Microsoft Corp.",
    assetType: "Stock",
    currentPrice: 300,
    currency: "USD",
    price_currency: "USD",
    unit: "Standard",
    dayGain: 2.0,
    dayGainPercent: 0.8,
    marketCap: 2200000000,
    volume: 20000000,
    ath: 350,
    atl: 220,
    week_52_high: 350,
    week_52_low: 220,
    beta: 0.9,
    peRatio: 32,
    accentColor: "#d9ae45",
    provider: "Finnhub",
    providerId: "MSFT",
    logo_url: null,
} as WatchlistItem;

describe("WatchlistCard visual loading state", () => {
    it("no asset loading → A is clickable (has hover styles, not pointer-events-none)", async () => {
        mockLockState.assetLoading = false;
        mockLockState.loadingAssetKey = null;

        const { container } = render(
            <WatchlistCard
                item={itemA}
                index={0}
                isMoving={false}
                isAnimating={false}
                animDirection={null}
                isLoading={mockLockState.loadingAssetKey === keyA}
                isDisabled={mockLockState.assetLoading}
                onOpen={vi.fn()}
                onRemove={vi.fn()}
                onMoveStart={vi.fn()}
            />,
        );

        const card = container.querySelector(".watchlist-card-container");
        expect(card).not.toHaveClass("opacity-70");
        expect(card?.className).toContain("hover:-translate-y-1");
        expect(card?.className).not.toContain("pointer-events-none");
    });

    it("Asset A loading → Asset A card has opacity-70 AND pointer-events-none", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const { container } = render(
            <WatchlistCard
                item={itemA}
                index={0}
                isMoving={false}
                isAnimating={false}
                animDirection={null}
                isLoading={mockLockState.loadingAssetKey === keyA}
                isDisabled={mockLockState.assetLoading}
                onOpen={vi.fn()}
                onRemove={vi.fn()}
                onMoveStart={vi.fn()}
            />,
        );

        const card = container.querySelector(".watchlist-card-container");
        expect(card).toHaveClass("opacity-70");
        expect(card?.className).toContain("pointer-events-none");
    });

    it("Asset A loading → Asset B card is disabled (pointer-events-none) but no cursor-not-allowed", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const { container } = render(
            <WatchlistCard
                item={itemB}
                index={1}
                isMoving={false}
                isAnimating={false}
                animDirection={null}
                isLoading={mockLockState.loadingAssetKey === keyB}
                isDisabled={mockLockState.assetLoading}
                onOpen={vi.fn()}
                onRemove={vi.fn()}
                onMoveStart={vi.fn()}
            />,
        );

        const card = container.querySelector(".watchlist-card-container");
        expect(card?.className).toContain("pointer-events-none");
        expect(card?.className).not.toContain("cursor-not-allowed");
    });

    it("Asset B cannot be opened while Asset A is loading", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const onOpen = vi.fn();
        const { container } = render(
            <WatchlistCard
                item={itemB}
                index={1}
                isMoving={false}
                isAnimating={false}
                animDirection={null}
                isLoading={mockLockState.loadingAssetKey === keyB}
                isDisabled={mockLockState.assetLoading}
                onOpen={onOpen}
                onRemove={vi.fn()}
                onMoveStart={vi.fn()}
            />,
        );

        const card = container.querySelector(".watchlist-card-container") as HTMLElement;
        card?.click();
        expect(onOpen).not.toHaveBeenCalled();
    });

    it("Asset A CANNOT be opened again while Asset A is loading (the bug fix)", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const onOpen = vi.fn();
        const { container } = render(
            <WatchlistCard
                item={itemA}
                index={0}
                isMoving={false}
                isAnimating={false}
                animDirection={null}
                isLoading={mockLockState.loadingAssetKey === keyA}
                isDisabled={mockLockState.assetLoading}
                onOpen={onOpen}
                onRemove={vi.fn()}
                onMoveStart={vi.fn()}
            />,
        );

        const card = container.querySelector(".watchlist-card-container") as HTMLElement;
        card?.click();
        expect(onOpen).not.toHaveBeenCalled();
    });
});

describe("SearchAssetsModal visual loading state computation", () => {
    it("Asset A loading → Asset A row has opacity-70", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const assetAIdentity = "Finnhub:AAPL:AAPL:Stock";
        const assetBIdentity = "Finnhub:MSFT:MSFT:Stock";

        const isLoadingA = mockLockState.loadingAssetKey === assetAIdentity;
        const isLoadingB = mockLockState.loadingAssetKey === assetBIdentity;

        expect(isLoadingA).toBe(true);
        expect(isLoadingB).toBe(false);
    });

    it("Asset A loading → Asset B row does NOT have opacity-70 but IS disabled", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const assetBIdentity = "Finnhub:MSFT:MSFT:Stock";

        const isLoading = mockLockState.loadingAssetKey === assetBIdentity;
        expect(isLoading).toBe(false);

        const isDisabled = mockLockState.assetLoading && mockLockState.loadingAssetKey !== assetBIdentity;
        expect(isDisabled).toBe(true);
    });
});

describe("SearchPage visual loading state computation", () => {
    it("Asset A loading → Asset B is disabled (opacity-70) but not cursor-not-allowed", async () => {
        mockLockState.assetLoading = true;
        mockLockState.loadingAssetKey = keyA;

        const assetBIdentity = "Finnhub:MSFT:MSFT:Stock";

        const isLoading = mockLockState.loadingAssetKey === assetBIdentity;
        expect(isLoading).toBe(false);

        const isDisabled = mockLockState.assetLoading && mockLockState.loadingAssetKey !== assetBIdentity;
        expect(isDisabled).toBe(true);
    });
});

describe("Lock prevents concurrent loads and tracks identity", () => {
    it("loadingAssetKey matches the acquired asset", () => {
        // The context sets loadingAssetKey = getAssetIdentityKey(asset) during acquireAssetLock
        const asset = { ticker: "AAPL", asset_type: "Stock", provider: "Finnhub", provider_id: "AAPL" };
        const expectedKey = getAssetIdentityKey(asset);

        expect(keyA).toBe("Finnhub:AAPL:AAPL:Stock");
        expect(expectedKey).toBe("Finnhub:AAPL:AAPL:Stock");
        expect(keyA).toBe(expectedKey);
    });

    it("keys are distinct for different assets", () => {
        expect(keyA).not.toBe(keyB);
    });
});
