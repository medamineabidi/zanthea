import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { searchAssets, getAssetDetails } from "@/lib/assetService";
import { getAssetIdentityKey } from "@/lib/utils";
import { normalizeError } from "@/lib/appError";
import { getInitialRange } from "@/types";
import type { SearchableAsset, AssetDetails, ChartPoint, AssetRef } from "@/types";

interface UseAssetSearchOptions {
  onSelectAsset?: (details: AssetDetails, history: ChartPoint[]) => void;
  onOpenAssetMeta?: (ticker: string, assetType: string, id: number | null | undefined, provider?: string, providerId?: string, displayName?: string, details?: AssetDetails) => Promise<void> | void;
  acquireAssetLock?: (asset: Partial<AssetRef> & { provider?: string; providerId?: string; provider_id?: string; assetType?: string; type?: string }) => boolean;
  releaseAssetLock?: () => void;
}

interface UseAssetSearchReturn {
  query: string;
  setQuery: (query: string) => void;
  results: SearchableAsset[];
  isLoading: boolean;
  loadingIdentity: string | null;
  error: string | null;
  activeType: AssetTypeFilter;
  setActiveType: (type: AssetTypeFilter) => void;
  filteredResults: SearchableAsset[];
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  confirmedIndex: number;
  setConfirmedIndex: (index: number) => void;
  searchVersion: number;
  setSearchVersion: (version: number) => void;
  handleRowClick: (asset: SearchableAsset) => Promise<void>;
  handleKeyDown: (e: React.KeyboardEvent) => void;
  submit: () => void;
  clear: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  listRef: React.RefObject<HTMLDivElement | null>;
}

const TYPE_FILTERS = ["All", "Crypto", "Stock", "ETF", "Commodity"] as const;
type AssetTypeFilter = typeof TYPE_FILTERS[number];

export function useAssetSearch({
  onSelectAsset,
  onOpenAssetMeta,
  acquireAssetLock,
  releaseAssetLock,
}: UseAssetSearchOptions = {}): UseAssetSearchReturn {
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState<AssetTypeFilter>("All");
  const [activeIndex, setActiveIndex] = useState(0);
  const [confirmedIndex, setConfirmedIndex] = useState(-1);
  const [searchVersion, setSearchVersion] = useState(0);
  const [results, setResults] = useState<SearchableAsset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingIdentity, setLoadingIdentity] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  const filteredResults = useMemo(() => {
    return results.filter((asset) => activeType === "All" || asset.type === activeType);
  }, [results, activeType]);

  const submit = useCallback(() => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      return;
    }
    const currentRequestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    searchAssets(trimmed)
      .then((data) => {
        if (currentRequestId !== requestIdRef.current) {
          return;
        }
        const mapped = data.map((asset) => ({
          ...asset,
          ticker: asset.ticker,
        }));
        setResults(mapped);
        setActiveIndex(0);
        setConfirmedIndex(0);
      })
       .catch((err) => {
         if (currentRequestId !== requestIdRef.current) {
           return;
         }
         console.error("search_assets", err);
         const norm = normalizeError(err, { operation: "search" });
         setError(norm.userMessage);
       })
      .finally(() => {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      });
  }, [query]);

  useEffect(() => {
    setConfirmedIndex(-1);
  }, [query]);

  const clear = useCallback(() => {
    setQuery("");
    setResults([]);
    setActiveIndex(0);
    setConfirmedIndex(-1);
    setSearchVersion(0);
    setError(null);
    setIsLoading(false);
    setLoadingIdentity(null);
    inputRef.current?.focus();
  }, []);

  const handleRowClick = useCallback(
    async (asset: SearchableAsset) => {
      const acquired = acquireAssetLock?.({ ticker: asset.ticker, name: asset.name, asset_type: asset.type, provider: asset.provider, providerId: asset.providerId });
      if (!acquired) return;
      setLoadingIdentity(getAssetIdentityKey(asset));
      setError(null);
      try {
        if (onOpenAssetMeta) {
          const details = await getAssetDetails(
            asset.ticker,
            asset.id,
            getInitialRange(asset.type),
            asset.provider || "",
            asset.providerId || "",
            asset.type || "",
            asset.name,
          );
          if (!details) {
            throw new Error("Asset details returned null");
          }
          await onOpenAssetMeta(asset.ticker, asset.type, asset.id, asset.provider, asset.providerId, asset.name, details);
        } else if (onSelectAsset) {
          const details = await getAssetDetails(
            asset.ticker,
            asset.id,
            getInitialRange(asset.type),
            asset.provider || "",
            asset.providerId || "",
            asset.type || "",
            asset.name,
          );
          if (!details) {
            throw new Error("Asset details returned null");
          }
          onSelectAsset(details, []);
        }
      } catch (err) {
        const norm = normalizeError(err, { operation: "asset details" });
        console.error("Failed to load asset details:", err);
        setError(norm.userMessage);
      } finally {
        setLoadingIdentity(null);
        releaseAssetLock?.();
      }
    },
    [onOpenAssetMeta, onSelectAsset, acquireAssetLock, releaseAssetLock],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, filteredResults.length - 1));
        setConfirmedIndex((i) => Math.min(i + 1, filteredResults.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
        setConfirmedIndex((i) => Math.max(i - 1, 0));
        return;
      }
    },
    [filteredResults.length],
  );

  return {
    query,
    setQuery,
    results,
    isLoading,
    loadingIdentity,
    error,
    activeType,
    setActiveType,
    filteredResults,
    activeIndex,
    setActiveIndex,
    confirmedIndex,
    setConfirmedIndex,
    searchVersion,
    setSearchVersion,
    handleRowClick,
    handleKeyDown,
    submit,
    clear,
    inputRef,
    listRef,
  };
}
