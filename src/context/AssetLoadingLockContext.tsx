import { createContext, useCallback, useContext, useState, useRef, type ReactNode } from "react";
import type { AssetRef } from "@/types";
import { getAssetIdentityKey } from "@/lib/utils";

interface AssetLoadingLockValue {
    assetLoading: boolean;
    loadingAssetKey: string | null;
    acquireAssetLock: (asset: Partial<AssetRef> & { provider?: string; providerId?: string; provider_id?: string; assetType?: string; type?: string }) => boolean;
    releaseAssetLock: () => void;
}

const AssetLoadingLockContext = createContext<AssetLoadingLockValue | undefined>(undefined);

export function AssetLoadingLockProvider({ children }: { children: ReactNode }) {
    const [assetLoading, setAssetLoading] = useState(false);
    const [loadingAssetKey, setLoadingAssetKey] = useState<string | null>(null);
    const lockRef = useRef(false);
    const lockOwnerRef = useRef<string | null>(null);

    const acquireAssetLock = useCallback((asset: Partial<AssetRef> & { provider?: string; providerId?: string; provider_id?: string; assetType?: string; type?: string }): boolean => {
        if (lockRef.current) {
            return false;
        }
        const key = getAssetIdentityKey(asset);
        lockRef.current = true;
        lockOwnerRef.current = key;
        setAssetLoading(true);
        setLoadingAssetKey(key);
        return true;
    }, []);

    const releaseAssetLock = useCallback(() => {
        lockRef.current = false;
        lockOwnerRef.current = null;
        setAssetLoading(false);
        setLoadingAssetKey(null);
    }, []);

    return (
        <AssetLoadingLockContext.Provider value={{ assetLoading, loadingAssetKey, acquireAssetLock, releaseAssetLock }}>
            {children}
        </AssetLoadingLockContext.Provider>
    );
}

export function useAssetLoadingLock(): AssetLoadingLockValue {
    const ctx = useContext(AssetLoadingLockContext);
    if (!ctx) {
        throw new Error("useAssetLoadingLock must be used within an AssetLoadingLockProvider");
    }
    return ctx;
}
