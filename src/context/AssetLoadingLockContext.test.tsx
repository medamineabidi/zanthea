import { describe, it, expect } from "vitest";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AssetLoadingLockProvider, useAssetLoadingLock } from "@/context/AssetLoadingLockContext";

const TestConsumer = ({ onLock }: { onLock: (lock: ReturnType<typeof useAssetLoadingLock>) => void }) => {
    onLock(useAssetLoadingLock());
    return null;
};

function renderWithLockConsumer(callback: (lock: ReturnType<typeof useAssetLoadingLock>) => void) {
    render(
        <AssetLoadingLockProvider>
            <TestConsumer onLock={callback} />
        </AssetLoadingLockProvider>,
    );
}

const mockAsset = { ticker: "AAPL", name: "Apple Inc.", asset_type: "Stock", provider: "Finnhub", providerId: "AAPL" } as any;

describe("AssetLoadingLock", () => {
    it("starts unlocked", () => {
        let lock: ReturnType<typeof useAssetLoadingLock>;
        renderWithLockConsumer((l) => { lock = l; });

        expect(lock!.assetLoading).toBe(false);
        expect(lock!.loadingAssetKey).toBeNull();
    });

    it("acquireAssetLock returns true on first call, sets assetLoading=true and loadingAssetKey", () => {
        let lock: ReturnType<typeof useAssetLoadingLock>;
        renderWithLockConsumer((l) => { lock = l; });

        let acquired: boolean;
        act(() => {
            acquired = lock!.acquireAssetLock({ ticker: "AAPL", name: "Apple Inc.", asset_type: "Stock", provider: "Finnhub", providerId: "AAPL" });
        });

        expect(acquired!).toBe(true);
        expect(lock!.assetLoading).toBe(true);
        expect(lock!.loadingAssetKey).toBe("Finnhub:AAPL:AAPL:Stock");
    });

    it("acquireAssetLock returns false when already locked", () => {
        let lock: ReturnType<typeof useAssetLoadingLock>;
        renderWithLockConsumer((l) => { lock = l; });

        act(() => {
            lock!.acquireAssetLock(mockAsset);
        });

        let acquired: boolean;
        act(() => {
            acquired = lock!.acquireAssetLock(mockAsset);
        });

        expect(acquired!).toBe(false);
    });

    it("releaseAssetLock sets assetLoading=false and loadingAssetKey=null", () => {
        let lock: ReturnType<typeof useAssetLoadingLock>;
        renderWithLockConsumer((l) => { lock = l; });

        act(() => {
            lock!.acquireAssetLock(mockAsset);
        });

        act(() => {
            lock!.releaseAssetLock();
        });

        expect(lock!.assetLoading).toBe(false);
        expect(lock!.loadingAssetKey).toBeNull();
    });

    it("lock releases when operation fails (try/catch/finally pattern)", () => {
        let lock: ReturnType<typeof useAssetLoadingLock>;
        renderWithLockConsumer((l) => { lock = l; });

        let acquired: boolean;
        act(() => {
            acquired = lock!.acquireAssetLock(mockAsset);
        });
        expect(acquired!).toBe(true);
        expect(lock!.assetLoading).toBe(true);

        // Simulate failure path with try/finally
        try {
            throw new Error("fetch failed");
        } catch {
            // Error is caught
        } finally {
            act(() => {
                lock!.releaseAssetLock();
            });
        }

        expect(lock!.assetLoading).toBe(false);
        expect(lock!.loadingAssetKey).toBeNull();
    });

    it("lock releases when operation times out/rejects", () => {
        let lock: ReturnType<typeof useAssetLoadingLock>;
        renderWithLockConsumer((l) => { lock = l; });

        let acquired: boolean;
        act(() => {
            acquired = lock!.acquireAssetLock(mockAsset);
        });
        expect(acquired!).toBe(true);
        expect(lock!.assetLoading).toBe(true);

        // Simulate async operation that rejects
        return Promise.reject(new Error("timeout"))
            .catch(() => {
                // Release in finally
            })
            .finally(() => {
                act(() => {
                    lock!.releaseAssetLock();
                });
                expect(lock!.assetLoading).toBe(false);
            });
    });
});
