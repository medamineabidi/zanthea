import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { X, Search, Hash, AlertTriangle, Bookmark, ChevronDown, ArrowUp } from "lucide-react";
import { searchAssets, getAssetDetails } from "@/lib/assetService";
import { type SearchableAsset, type AssetDetails, type ChartPoint, getInitialRange, type WatchlistItem, type AssetRef } from "@/types";
import { AssetLogo } from "./AssetLogo";
import { ZantheaModal, type ZantheaModalRef } from "./ZantheaModal";
import { ZantheaContextMenu } from "@/components/shared/ZantheaContextMenu";
import { ZantheaTooltip } from "@/components/shared/ZantheaTooltip";
import { useAssetLoadingLock } from "@/context/AssetLoadingLockContext";
import { normalizeError } from "@/lib/appError";
import OverlayScroll from "@/components/OverlayScroll";
import { formatAssetIdentity, getAssetIdentityKey, getAssetTypeIndicatorColor, getAssetTypeHoverClasses, getAssetTypeSelectedClasses, getAssetTypeColorHex, SELECTOR_TRIGGER_ACTIVE_CLASS, SELECTOR_CHEVRON_OPEN_CLASS, SELECTOR_CHEVRON_CLOSED_CLASS } from "@/lib/utils";

type AssetTypeFilter = "All" | "Crypto" | "Stock" | "ETF" | "Commodity";

const TYPE_FILTERS: AssetTypeFilter[] = ["All", "Crypto", "Stock", "ETF", "Commodity"];

const TYPE_COLORS: Record<string, string> = {
  Crypto: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  Stock: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  ETF: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  Commodity: "border-purple-500/30 bg-purple-500/10 text-purple-300",
  Other: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
};

interface SearchAssetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAsset?: (details: AssetDetails, history: ChartPoint[]) => void;
  onAddToWatchlist?: (asset: SearchableAsset) => void;
  onToggleWatchlist?: (asset: SearchableAsset) => Promise<void>;
  watchlistItems?: WatchlistItem[];
  onOpenAssetMeta?: (ticker: string, assetType: string, id: number | null | undefined, provider?: string, providerId?: string, displayName?: string, details?: AssetDetails) => Promise<void> | void;
}

export function SearchAssetsModal({ isOpen, onClose, onSelectAsset, onAddToWatchlist, onToggleWatchlist, watchlistItems, onOpenAssetMeta }: SearchAssetsModalProps) {
    const { assetLoading, loadingAssetKey, acquireAssetLock, releaseAssetLock } = useAssetLoadingLock();
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState<AssetTypeFilter>("All");
  const [activeIndex, setActiveIndex] = useState(0);
  const [confirmedIndex, setConfirmedIndex] = useState(-1);
  const [searchVersion, setSearchVersion] = useState(0);
  const [results, setResults] = useState<SearchableAsset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingIdentity, setLoadingIdentity] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  const filteredResults = useMemo(() => {
    if (activeType === "All") return results;
    return results.filter((asset) => asset.type === activeType);
  }, [results, activeType]);

  useEffect(() => {
    setConfirmedIndex(-1);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    if (query.trim().length === 0 && hasSearched) {
      setHasSearched(false);
      setResults([]);
      setActiveIndex(0);
      setError(null);
    }
  }, [query, isOpen, hasSearched]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setActiveType("All");
      setActiveIndex(0);
      setConfirmedIndex(-1);
      setSearchVersion(0);
      setResults([]);
      setHasSearched(false);
      setError(null);
      setLoadingIdentity(null);
    } else {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Scroll active item into view
   useEffect(() => {
    const list = scrollerRef.current;
    if (!list) return;
    const container = list.firstElementChild as HTMLElement | null;
    if (!container) return;
    const activeEl = container.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const submit = useCallback(() => {
    const trimmed = query.trim();
    if (trimmed.length === 0 || isLoading) {
      return;
    }
    const currentRequestId = ++requestIdRef.current;
    setHasSearched(true);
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
          setSearchVersion((v) => v + 1);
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
  }, [query, isLoading]);

  function handleClear() {
    setQuery("");
    setResults([]);
    setActiveIndex(0);
    setError(null);
    setHasSearched(false);
    setLoadingIdentity(null);
  }

  function handleClose() {
    modalRef.current?.close();
  }

  async function handleRowClick(asset: SearchableAsset) {
    const acquired = acquireAssetLock({ ticker: asset.ticker, name: asset.name, asset_type: asset.type, provider: asset.provider, providerId: asset.providerId });
    if (!acquired) return;
    console.log("[ASSET_OPEN_FRONTEND]", JSON.stringify({
      symbol: asset.ticker,
      provider: asset.provider,
      provider_id: asset.providerId,
      asset_type: asset.type,
      name: asset.name,
    }, null, 2));
    console.log("[SELECTED ASSET]", asset);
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
            asset.type,
            asset.name,
        );
        if (!details) {
          throw new Error("Asset details returned null");
        }
        await onOpenAssetMeta(asset.ticker, asset.type, asset.id, asset.provider, asset.providerId, asset.name, details);
        handleClose();
      } else if (onSelectAsset) {
        const details = await getAssetDetails(
            asset.ticker,
            asset.id,
            getInitialRange(asset.type),
            asset.provider || "",
            asset.providerId || "",
            asset.type,
            asset.name,
        );
        if (!details) {
          throw new Error("Asset details returned null");
        }
        onSelectAsset(details, []);
        handleClose();
      }
    } catch (err) {
      const norm = normalizeError(err, { operation: "asset details" });
      console.error("Failed to load asset details:", err);
      setError(norm.userMessage);
    } finally {
      setLoadingIdentity(null);
      releaseAssetLock();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      handleClose();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (
        loadingIdentity == null &&
        confirmedIndex >= 0 &&
        confirmedIndex < filteredResults.length
      ) {
        handleRowClick(filteredResults[confirmedIndex]);
        return;
      }
      submit();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(0, filteredResults.length - 1)));
      setConfirmedIndex((i) => Math.min(i + 1, Math.max(0, filteredResults.length - 1)));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      setConfirmedIndex((i) => Math.max(i - 1, 0));
      return;
    }
  }

  const handleTypeSelect = useCallback((type: AssetTypeFilter) => {
    setActiveType(type);
    setSelectorOpen(false);
  }, [setActiveType]);

  const modalRef = useRef<ZantheaModalRef>(null);

  return (
      <ZantheaModal
          ref={modalRef}
          isOpen={isOpen}
          onClose={onClose}
          className="w-full max-w-2xl"
      >
        {/* Search Input Area */}
        <div onKeyDown={handleKeyDown} className={`flex items-center gap-3 px-5 py-4 ${hasSearched ? "border-b border-zinc-800/80" : ""}`}>
          <Search className="h-5 w-5 text-zinc-500 shrink-0" />
          <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, ticker, or exchange..."
              className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-600 outline-none"
          />
          {query.trim().length > 0 && (
              <ZantheaTooltip content="Clear">
              <button
                  onClick={handleClear}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition-all duration-150 hover:text-zinc-300 hover:bg-white/[0.06] hover:scale-110 active:scale-90"
                  aria-label="Clear search"
                  type="button"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              </ZantheaTooltip>
          )}
          {/* Inline Asset Type Selector */}
          <ZantheaContextMenu
              open={selectorOpen}
              onOpenChange={setSelectorOpen}
              align="right"
              width="w-32"
              portal
              trigger={
                <button
                    onClick={() => setSelectorOpen((prev) => !prev)}
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-ui transition-all duration-200 ${
                        selectorOpen
                            ? SELECTOR_TRIGGER_ACTIVE_CLASS
                            : "border-zinc-800/60 bg-zinc-900/80 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                    }`}
                    type="button"
                >
                  <span>{activeType}</span>
                  <ChevronDown
                      className={`h-3 w-3 transition-transform duration-200 ${
                          selectorOpen ? SELECTOR_CHEVRON_OPEN_CLASS : SELECTOR_CHEVRON_CLOSED_CLASS
                      }`}
                  />
                </button>
              }
          >
            {TYPE_FILTERS.map((type) => (
                <button
                    key={type}
                    onClick={() => handleTypeSelect(type)}
                    className={`zanthea-context-item relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-ui transition-colors duration-150 ${
                        activeType === type
                            ? "text-zinc-100"
                            : "text-zinc-500 hover:text-zinc-200"
                    }`}
                >
                  {activeType === type && (
                      <span className="zanthea-context-item-active absolute inset-0 rounded-lg bg-gradient-to-r from-[#AB8A5D]/15 to-transparent" />
                  )}
                  <span className="relative flex items-center gap-2">
                    {type}
                  </span>
                </button>
            ))}
          </ZantheaContextMenu>
          <ZantheaTooltip content="Search">
          <button
              onClick={submit}
              disabled={query.trim().length === 0 || isLoading}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#AB8A5D]/40 bg-[#AB8A5D]/10 text-[#AB8A5D] transition-all duration-150 hover:border-[#AB8A5D]/60 hover:bg-[#AB8A5D]/20 disabled:opacity-40"
              aria-label="Submit search"
              type="button"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          </ZantheaTooltip>
        </div>

        {/* Expansion region — always rendered, height interpolates via grid-template-rows.
            Collapsed: 0fr, expanded: 1fr. The modal's actual height visibly transitions. */}
        <div className={`zanthea-quick-search-expansion ${hasSearched ? "is-expanded" : ""}`}>
          <div className="zanthea-quick-search-expansion-inner">
            {/* Results List */}
            <OverlayScroll scrollerRef={scrollerRef} className="h-full max-h-[55vh]">
              {error && (
                  <div className="flex flex-col items-center justify-center py-8 text-red-400">
                    <AlertTriangle className="h-8 w-8 mb-3 opacity-60" />
                    <p className="text-sm font-ui">Unable to load asset details</p>
                    <button
                        onClick={() => setError(null)}
                        className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs font-ui text-red-300 transition-colors hover:bg-red-500/20 hover:border-red-500/50"
                    >
                      Retry
                    </button>
                  </div>
              )}
              {isLoading ? (
                  <div className="flex flex-col items-center justify-center py-14 text-zinc-600">
                    <p className="text-sm font-ui">Searching...</p>
                  </div>
              ) : filteredResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-zinc-600">
                    <Hash className="h-8 w-8 mb-3 opacity-40" />
                    <p className="text-sm font-ui">No assets found</p>
                    <p className="text-xs text-zinc-700 mt-1">Try a different search term</p>
                  </div>
              ) : (
                  filteredResults.map((asset, idx) => (
                       <AssetRow
                           key={`${getAssetIdentityKey(asset)}-${searchVersion}`}
                           asset={asset}
                           isActive={idx === activeIndex}
                           index={idx}
                             isLoading={loadingAssetKey === getAssetIdentityKey(asset)}
                            isDisabled={assetLoading && loadingAssetKey !== getAssetIdentityKey(asset)}
                            onClick={handleRowClick}
                           onAddToWatchlist={onAddToWatchlist}
                           onToggleWatchlist={onToggleWatchlist}
                           watchlistItems={watchlistItems}
                       />
                  ))
              )}
            </OverlayScroll>
          </div>
        </div>
      </ZantheaModal>
  );
}

function AssetRow({
                    asset,
                    isActive,
                    index,
                    isLoading,
                    isDisabled = false,
                    onClick,
                    onAddToWatchlist,
                    onToggleWatchlist,
                    watchlistItems,
                  }: {
  asset: SearchableAsset;
  isActive: boolean;
  index: number;
  isLoading?: boolean;
  isDisabled?: boolean;
  onClick?: (asset: SearchableAsset) => void;
  onAddToWatchlist?: (asset: SearchableAsset) => void;
  onToggleWatchlist?: (asset: SearchableAsset) => Promise<void>;
  watchlistItems?: WatchlistItem[];
}) {
  const identity = formatAssetIdentity({
    ticker: asset.ticker,
    name: asset.name,
    asset_type: asset.type,
    type: asset.type,
    exchange: asset.exchange,
  });

  const searchIdentityKey = getAssetIdentityKey(asset);
  const isWatched = watchlistItems?.some(item => getAssetIdentityKey(item) === searchIdentityKey) ?? false;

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
             disabled={isLoading || isDisabled}
className={`flex w-full items-center gap-4 px-5 py-3.5 text-left transition-all duration-150 border-l-2 ${
                  isActive
                      ? `${getAssetTypeIndicatorColor(asset.type)} ${getAssetTypeSelectedClasses(asset.type)}`
                      : "border-l-transparent"
              } ${getAssetTypeHoverClasses(asset.type)} ${isLoading ? "opacity-70" : ""}`}
         >
           {/* Logo */}
           <div className="shrink-0">
             <AssetLogo asset={{ ticker: asset.ticker, name: asset.name, asset_type: asset.type, logo_url: asset.logo_url } as AssetRef} size={32} />
           </div>

          {/* Name + type */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <div className="truncate text-sm font-medium text-zinc-100">{identity.primary}</div>
              <span
                  className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-mono ${
                      TYPE_COLORS[asset.type]
                  }`}
              >
              {identity.assetType}
            </span>
            </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                <span className="truncate">{identity.secondary}</span>
                {identity.exchange && (
                  <>
                    <span className="text-zinc-500 shrink-0">·</span>
                    <span className="truncate">{identity.exchange}</span>
                  </>
                )}
              </div>
          </div>
        </button>

        {/* Watchlist action */}
        {(onAddToWatchlist || onToggleWatchlist) && (
            <button
                onClick={(e) => {
                  e.stopPropagation();
                  const handler = onToggleWatchlist || onAddToWatchlist;
                  if (handler) handler(asset);
                }}
                className="absolute right-6 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-500 transition-colors duration-150 hover:text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900"
            >
              <Bookmark
                  className={`h-4 w-4 transition-opacity duration-150 ${isWatched ? "hover:opacity-90" : ""}`}
                  style={
                      isWatched
                          ? { color: getAssetTypeColorHex(asset.type), fill: getAssetTypeColorHex(asset.type) }
                          : undefined
                  }
              />
            </button>
        )}
      </div>
  );
}
