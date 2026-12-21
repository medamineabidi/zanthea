import { describe, it, expect } from "vitest";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AssetLoadingLockProvider, useAssetLoadingLock } from "@/context/AssetLoadingLockContext";
import type { AssetRef } from "@/types";

const assetA: AssetRef = {
    ticker: "NVDA",
    name: "NVIDIA Corp.",
    asset_type: "Stock",
};

const assetB: AssetRef = {
    ticker: "AAPL",
    name: "Apple Inc.",
    asset_type: "Stock",
};

describe("Asset Loading Lock - Race Condition Prevention", () => {
    it("Click Asset A starts the loading operation", () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        expect(lock!.assetLoading).toBe(false);

        let acquired: boolean;
        act(() => {
            acquired = lock!.acquireAssetLock(assetA);
        });

        expect(acquired!).toBe(true);
        expect(lock!.assetLoading).toBe(true);
    });

    it("Clicking Asset B while A is loading does nothing (lock rejects immediately)", () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        // Start loading Asset A — synchronous lock acquisition
        let aAcquired: boolean;
        act(() => {
            aAcquired = lock!.acquireAssetLock(assetA);
        });
        expect(aAcquired!).toBe(true);
        expect(lock!.assetLoading).toBe(true);

        // Immediately try to acquire for Asset B — WITHOUT waiting for React re-render
        // This tests the synchronous mutex behavior
        let bAcquired: boolean;
        act(() => {
            bAcquired = lock!.acquireAssetLock(assetB);
        });

        expect(bAcquired!).toBe(false);
    });

    it("Clicking Asset A again while A is loading does nothing (double-click prevention)", () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        let firstAcquired: boolean;
        act(() => {
            firstAcquired = lock!.acquireAssetLock(assetA);
        });
        expect(firstAcquired!).toBe(true);

        // Simulate double-click — second click checks synchronously
        let secondAcquired: boolean;
        act(() => {
            secondAcquired = lock!.acquireAssetLock(assetA);
        });

        expect(secondAcquired!).toBe(false);
    });

    it("Asset B becomes clickable after A completes", () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        // Click A
        let aAcquired: boolean;
        act(() => {
            aAcquired = lock!.acquireAssetLock(assetA);
        });
        expect(aAcquired!).toBe(true);

        // Simulate A completing (finally block)
        act(() => {
            lock!.releaseAssetLock();
        });

        expect(lock!.assetLoading).toBe(false);

        // Now B should be clickable
        let bAcquired: boolean;
        act(() => {
            bAcquired = lock!.acquireAssetLock(assetB);
        });

        expect(bAcquired!).toBe(true);
    });

    it("Lock releases when A fails", () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        act(() => {
            lock!.acquireAssetLock(assetA);
        });

        expect(lock!.assetLoading).toBe(true);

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
    });

    it("Lock releases when A times out/rejects", async () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        act(() => {
            lock!.acquireAssetLock(assetA);
        });

        expect(lock!.assetLoading).toBe(true);

        try {
            await Promise.reject(new Error("timeout"));
        } catch {
            // Caught
        } finally {
            act(() => {
                lock!.releaseAssetLock();
            });
        }

        expect(lock!.assetLoading).toBe(false);
    });

    it("Two asset-loading operations can never run concurrently", () => {
        let lock: ReturnType<typeof useAssetLoadingLock> | null = null;

        const AssetClicker = () => {
            lock = useAssetLoadingLock();
            return null;
        };

        render(
            <AssetLoadingLockProvider>
                <AssetClicker />
            </AssetLoadingLockProvider>,
        );

        const lockChecks: boolean[] = [];

        // Simulate two concurrent click handlers — SYNCHRONOUS check, no React re-render between
        const simulateClickA = () => {
            const acquired = lock!.acquireAssetLock(assetA);
            lockChecks.push(acquired);
        };

        const simulateClickB = () => {
            const acquired = lock!.acquireAssetLock(assetB);
            lockChecks.push(acquired);
        };

        // acquireAssetLock uses synchronous useRef — even without act(), lockRef.current is set
        simulateClickA(); // → true (lock acquired synchronously)
        simulateClickB(); // → false (lock already held, even before React re-rendered)

        expect(lockChecks).toEqual([true, false]);

        // Release A
        act(() => {
            lock!.releaseAssetLock();
        });

        // Now B can start
        simulateClickB();

        expect(lockChecks).toEqual([true, false, true]);
    });
});
