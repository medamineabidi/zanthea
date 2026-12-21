import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useAssetSearch } from "@/hooks/useAssetSearch";
import { AssetLoadingLockProvider, useAssetLoadingLock } from "@/context/AssetLoadingLockContext";
import type { SearchableAsset, AssetDetails } from "@/types";
import * as assetService from "@/lib/assetService";

vi.mock("@/lib/assetService", () => ({
    getAssetDetails: vi.fn(),
    searchAssets: vi.fn(),
    getInitialRange: vi.fn().mockReturnValue("1M"),
    candlesToChartPoints: vi.fn().mockReturnValue([]),
    setAssetDetailsCache: vi.fn(),
    CHART_CACHE: new Map(),
    bumpChartRevision: vi.fn(),
    handleMarketDataError: vi.fn(),
    clearPendingRequests: vi.fn(),
    getTimeRanges: vi.fn(),
}));

vi.mock("@/lib/utils", () => ({
    getAssetIdentityKey: (asset: any) => `${asset.provider || ""}:${asset.providerId || asset.provider_id || ""}:${asset.ticker || ""}:${asset.assetType || asset.asset_type || asset.type || ""}`,
    formatAssetIdentity: (asset: any) => ({ primary: asset.ticker, secondary: asset.name, assetType: asset.type, exchange: asset.exchange }),
    getAssetTypeIndicatorColor: () => "border-blue-500",
    getAssetTypeHoverClasses: () => "hover:bg-white/[0.04]",
    getAssetTypeSelectedClasses: () => "bg-blue-500",
    getAssetTypeColorHex: () => "#3b82f6",
    TYPE_COLORS: {},
    SELECTOR_TRIGGER_ACTIVE_CLASS: "",
    SELECTOR_CHEVRON_OPEN_CLASS: "",
    SELECTOR_CHEVRON_CLOSED_CLASS: "",
}));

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
};

const mockDetails = {
    asset: { id: 1, ticker: "NVDA", name: "NVIDIA Corporation", asset_type: "Stock", exchange: "NASDAQ", provider: "Finnhub", providerId: "NVDA" },
    name: "NVIDIA Corporation",
    candles: [],
    charts: [],
    range: "1M",
    provider: "Finnhub",
    providerId: "NVDA",
    price: 100,
    change24h: 2.5,
    currency: "USD",
    unit: "Standard",
    logo_url: null,
} as any as AssetDetails;

const TestWrapper = ({ children }: { children: React.ReactNode }) => (
    <AssetLoadingLockProvider>
        {children}
    </AssetLoadingLockProvider>
);

// Helper: renders useAssetSearch inside the lock provider, passing the lock functions
function useAssetSearchInProvider(options: Parameters<typeof useAssetSearch>[0] = {}) {
    const result: any = {};
    const Consumer = () => {
        const lock = useAssetLoadingLock();
        Object.assign(result, useAssetSearch({
            ...options,
            acquireAssetLock: lock.acquireAssetLock,
            releaseAssetLock: lock.releaseAssetLock,
        }));
        return null;
    };
    render(<TestWrapper><Consumer /></TestWrapper>);
    return result as ReturnType<typeof useAssetSearch>;
}

describe("useAssetSearch asset-loading lock", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("Click Asset A starts loading (getAssetDetails called)", async () => {
        const onOpenAssetMeta = vi.fn().mockResolvedValue(undefined);
        vi.mocked(assetService.getAssetDetails).mockResolvedValue(mockDetails);

        const hook = useAssetSearchInProvider({ onOpenAssetMeta });

        await act(async () => {
            await hook.handleRowClick(mockAssetA);
        });

        expect(assetService.getAssetDetails).toHaveBeenCalledWith(
            "NVDA", 1, "1W", "Finnhub", "NVDA", "Stock", "NVIDIA Corporation"
        );
        expect(onOpenAssetMeta).toHaveBeenCalledTimes(1);
    });

    it("Click Asset B while A is loading does nothing (getAssetDetails(B) NOT called)", async () => {
        const onOpenAssetMeta = vi.fn().mockResolvedValue(undefined);
        let resolveA: (value: any) => void;
        const pendingPromise = new Promise((resolve) => { resolveA = resolve; });
        vi.mocked(assetService.getAssetDetails).mockReturnValueOnce(pendingPromise as any);

        const hook = useAssetSearchInProvider({ onOpenAssetMeta });

        // Start Asset A click (async — will hang until resolved)
        act(() => {
            void hook.handleRowClick(mockAssetA);
        });

        // Wait for getAssetDetails(A) to be called
        await waitForMicrotasks();

        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(1);

        // Immediately try to click Asset B — should be blocked by synchronous lock
        act(() => {
            void hook.handleRowClick(mockAssetB);
        });

        // getAssetDetails(B) should NOT have been called
        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(1);

        // Resolve A
        act(() => {
            resolveA!(mockDetails);
        });
        await waitForMicrotasks();
    });

    it("Double-click Asset A: only one getAssetDetails call", async () => {
        const onOpenAssetMeta = vi.fn().mockResolvedValue(undefined);
        let resolveA: (value: any) => void;
        const pendingPromise = new Promise((resolve) => { resolveA = resolve; });
        vi.mocked(assetService.getAssetDetails).mockReturnValueOnce(pendingPromise as any);

        const hook = useAssetSearchInProvider({ onOpenAssetMeta });

        // Double-click: call handleRowClick twice synchronously
        act(() => {
            hook.handleRowClick(mockAssetA);
            hook.handleRowClick(mockAssetA);
        });

        await waitForMicrotasks();

        // Only one getAssetDetails call — the second was blocked
        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(1);

        act(() => {
            resolveA!(mockDetails);
        });
        await waitForMicrotasks();
    });

    it("After Asset A completes, Asset B becomes clickable", async () => {
        const onOpenAssetMeta = vi.fn().mockResolvedValue(undefined);
        vi.mocked(assetService.getAssetDetails).mockResolvedValue(mockDetails);

        const hook = useAssetSearchInProvider({ onOpenAssetMeta });

        // Click A
        await act(async () => {
            await hook.handleRowClick(mockAssetA);
        });

        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(1);

        // Click B
        await act(async () => {
            await hook.handleRowClick(mockAssetB);
        });

        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(2);
    });

    it("Lock releases when A fails", async () => {
        const onOpenAssetMeta = vi.fn().mockResolvedValue(undefined);
        vi.mocked(assetService.getAssetDetails).mockRejectedValueOnce(new Error("fetch failed"));

        const hook = useAssetSearchInProvider({ onOpenAssetMeta });

        try {
            await act(async () => {
                await hook.handleRowClick(mockAssetA);
            });
        } catch {
            // Error is caught internally by handleRowClick's try/catch
        }

        // Lock should be released after failure
        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(1);

        // Now B should work
        vi.mocked(assetService.getAssetDetails).mockResolvedValue(mockDetails);
        await act(async () => {
            await hook.handleRowClick(mockAssetB);
        });

        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(2);
    });

    it("Lock releases when A rejects (timeout)", async () => {
        const onOpenAssetMeta = vi.fn().mockResolvedValue(undefined);
        vi.mocked(assetService.getAssetDetails).mockRejectedValueOnce(new Error("timeout"));

        const hook = useAssetSearchInProvider({ onOpenAssetMeta });

        await act(async () => {
            await hook.handleRowClick(mockAssetA).catch(() => {});
        });

        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(1);

        // B should work now
        vi.mocked(assetService.getAssetDetails).mockResolvedValue(mockDetails);
        await act(async () => {
            await hook.handleRowClick(mockAssetB);
        });

        expect(assetService.getAssetDetails).toHaveBeenCalledTimes(2);
    });
});

function waitForMicrotasks() {
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
}
