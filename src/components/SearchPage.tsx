import { useState, useEffect, useRef, useCallback } from "react";
import { Search, ArrowUp, X, ChevronDown, Bookmark } from "lucide-react";
import { useAssetSearch } from "@/hooks/useAssetSearch";
import { AssetLogo } from "@/components/AssetLogo";
import { LoadingState } from "@/components/shared/LoadingState";
import { getAssetIdentityKey, formatAssetIdentity, getAssetTypeIndicatorColor, getAssetTypeHoverClasses, getAssetTypeSelectedClasses, getAssetTypeColorHex, TYPE_COLORS, SELECTOR_TRIGGER_ACTIVE_CLASS, SELECTOR_CHEVRON_OPEN_CLASS, SELECTOR_CHEVRON_CLOSED_CLASS } from "@/lib/utils";
import { useProfile } from "@/context/ProfileContext";
import { useAssetLoadingLock } from "@/context/AssetLoadingLockContext";
import { ZantheaContextMenu } from "@/components/shared/ZantheaContextMenu";
import { ZantheaTooltip } from "@/components/shared/ZantheaTooltip";
import { PageShell } from "@/components/shared/PageShell";
import OverlayScroll from "@/components/OverlayScroll";
import type { SearchableAsset, WatchlistItem } from "@/types";

const TYPE_FILTERS = ["All", "Crypto", "Stock", "ETF", "Commodity"] as const;
type AssetTypeFilter = typeof TYPE_FILTERS[number];

/* ------------------------------------------------------------------ */
/* Intro phrases: `word` is the part that receives the animated line   */
/* ------------------------------------------------------------------ */
interface SearchIntro {
  before: string;
  word: string;
  after: string;
}

const SEARCH_INTROS: SearchIntro[] = [
  { before: "What's ", word: "catching your eye", after: "?" },
  { before: "What's on your ", word: "radar", after: " today?" },
  { before: "Got a ", word: "hunch", after: "? Let's look it up." },
  { before: "Tell me what you're ", word: "watching", after: "." },
  { before: "Name it, and we'll ", word: "pull it up", after: "." },
  { before: "Heard a ", word: "name", after: "? Look it up." },
  { before: "Ready when ", word: "you are", after: "." },
  { before: "Let's find something ", word: "interesting", after: "." },
  { before: "Curious about a coin, stock, or ", word: "fund", after: "?" },
  { before: "Where to ", word: "next", after: "?" },
];

const pickIntro = () => SEARCH_INTROS[Math.floor(Math.random() * SEARCH_INTROS.length)];

/* ------------------------------------------------------------------ */
/* Animated underline ("Gilded aurora")                                */
/* 1. graphite line grows from nothing to the full word width          */
/* 2. a colour band fades in from nothing, flows through twice, and    */
/*    fades out to nothing                                             */
/* 3. the line shrinks away the same way it appeared                   */
/* ------------------------------------------------------------------ */
const LINE_BASE = "#4d5356";
const BAND_COLORS = ["#e3c58f", "#5eead4", "#7dd3fc", "#c4b5fd"] as const; // gold -> teal -> sky -> lavender

const withAlpha = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const [C1, C2, C3, C4] = BAND_COLORS;
// Band sits in the middle 40% of a 400%-wide image, with fully transparent tails,
// so it is completely off the line at the start and end of every pass.
const BAND_GRADIENT = `linear-gradient(90deg, ${withAlpha(C1, 0)} 0%, ${withAlpha(C1, 0)} 28%, ${C1} 36%, ${C2} 45%, ${C3} 55%, ${C4} 64%, ${withAlpha(C4, 0)} 72%, ${withAlpha(C4, 0)} 100%)`;
// Softly fades the colour at both ends of the line itself.
const END_FADE_MASK = "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function IntroHeading({ intro }: { intro: SearchIntro }) {
  const lineRef = useRef<HTMLSpanElement>(null);
  const bandRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const line = lineRef.current;
    const band = bandRef.current;
    if (!line || !band) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    const running: Animation[] = [];
    const play = (el: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      const anim = el.animate(keyframes, options);
      running.push(anim);
      return anim.finished;
    };

    (async () => {
      try {
        await sleep(700);
        if (cancelled) return;

        // 1. appears out of nothing and stretches to the full word width
        await play(
            line,
            [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
            { duration: 750, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
        );
        if (cancelled) return;

        // 2. a band of colour emerges from nothing, flows through twice, vanishes
        await play(
            band,
            [{ backgroundPosition: "100% 0" }, { backgroundPosition: "0% 0" }],
            { duration: 1150, iterations: 2, easing: "ease-in-out", fill: "forwards" }
        );
        if (cancelled) return;

        // 3. disappears the same way it appeared
        await play(
            line,
            [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
            { duration: 650, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }
        );
      } catch {
        // animation cancelled on unmount / intro change
      }
    })();

    return () => {
      cancelled = true;
      running.forEach((a) => a.cancel());
    };
  }, [intro]);

  return (
      <h1 className="text-center font-ui text-2xl font-semibold tracking-normal text-zinc-100 sm:text-3xl">
        {intro.before}
        <span className="relative inline-block">
          {intro.word}
          <span
              ref={lineRef}
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 left-0 right-0 h-[2px] rounded-full"
              style={{
                backgroundColor: LINE_BASE,
                transform: "scaleX(0)",
                transformOrigin: "0% 50%",
              }}
          >
            <span
                ref={bandRef}
                className="absolute inset-0 rounded-full"
                style={{
                  backgroundImage: BAND_GRADIENT,
                  backgroundSize: "400% 100%",
                  backgroundPosition: "100% 0",
                  WebkitMaskImage: END_FADE_MASK,
                  maskImage: END_FADE_MASK,
                }}
            />
          </span>
        </span>
        {intro.after}
      </h1>
  );
}

interface SearchPageProps {
  onSelectAsset?: (details: any, history: any[]) => void;
  onOpenAssetMeta?: (ticker: string, assetType: string, id: number | null | undefined, provider?: string, providerId?: string, displayName?: string, details?: any) => Promise<void> | void;
  onAddToWatchlist?: (asset: SearchableAsset) => void;
  onToggleWatchlist?: (asset: SearchableAsset) => Promise<void>;
  watchlistItems?: WatchlistItem[];
}

export function SearchPage({ onSelectAsset, onOpenAssetMeta, onAddToWatchlist, onToggleWatchlist, watchlistItems }: SearchPageProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [intro, setIntro] = useState<SearchIntro>(pickIntro);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const { profile } = useProfile();
  const { assetLoading, loadingAssetKey, acquireAssetLock, releaseAssetLock } = useAssetLoadingLock();

  const {
    query,
    setQuery,
    isLoading,
    loadingIdentity,
    error,
    filteredResults,
    activeIndex,
    confirmedIndex,
    searchVersion,
    handleRowClick,
    handleKeyDown,
    submit,
    clear,
    inputRef: hookInputRef,
    activeType,
    setActiveType,
  } = useAssetSearch({
    onSelectAsset,
    onOpenAssetMeta,
    acquireAssetLock,
    releaseAssetLock,
  });

  const mergedInputRef = hookInputRef || inputRef;
  const hasQuery = query.trim().length > 0;
  const showResults = hasQuery && (hasSearched || filteredResults.length > 0);

  useEffect(() => {
    setIntro(pickIntro());
  }, [profile]);

  useEffect(() => {
    const timer = setTimeout(() => {
      mergedInputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, [mergedInputRef]);

  useEffect(() => {
    if (error) {
      setLocalError(error);
    }
  }, [error]);

  useEffect(() => {
    const list = scrollerRef.current;
    if (!list) return;

    const container = list.firstElementChild as HTMLElement | null;
    if (!container) return;

    const activeEl = container.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setLocalError(null);
    if (hasSearched) {
      setHasSearched(false);
    }
  };

  const handleClear = useCallback(() => {
    clear();
    setSelectorOpen(false);
    setHasSearched(false);
  }, [clear]);

  const handleSubmitLocal = useCallback(() => {
    if (!hasQuery || isLoading) return;
    submit();
    setHasSearched(true);
  }, [hasQuery, isLoading, submit]);

  const handleKeyDownLocal = useCallback((e: React.KeyboardEvent) => {
    handleKeyDown(e);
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
      handleSubmitLocal();
    }
  }, [handleKeyDown, handleSubmitLocal, loadingIdentity, filteredResults, confirmedIndex, handleRowClick]);

  const handleTypeSelect = useCallback((type: AssetTypeFilter) => {
    setActiveType(type);
    setSelectorOpen(false);
  }, [setActiveType]);

  const isWatched = (asset: SearchableAsset) => {
    return watchlistItems?.some((item) => getAssetIdentityKey(item) === getAssetIdentityKey(asset)) ?? false;
  };

  return (
      <PageShell>
        <div className="relative flex h-full w-full flex-col items-center">
          <div
              className={`zanthea-search-shell w-full max-w-2xl flex flex-col items-center gap-7 px-4 ${
                  showResults ? "is-active" : ""
              }`}
          >
            {/* Introduction */}
            <IntroHeading intro={intro} />

            {/* Search Input */}
            <div className="relative w-full">
              <div
                  className={`zanthea-search-pill flex items-center gap-2.5 rounded-full border py-3 pl-5 pr-3 transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-[#AB8A5D]/40 focus-within:shadow-[0_0_0_4px_rgba(171,138,93,0.08)] ${
                      showResults
                          ? "border-zinc-700/60 bg-[#0b0d0c]/90 shadow-[0_8px_30px_-8px_rgba(0,0,0,0.5)]"
                          : "border-zinc-800/60 bg-[#0b0d0c]/70 shadow-[0_0_0_4px_rgba(171,138,93,0.04)]"
                  }`}
              >
                <Search className="h-5 w-5 shrink-0 text-zinc-500" />
                <input
                    ref={mergedInputRef}
                    value={query}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownLocal}
                    placeholder="Search for a stock, ETF, crypto…"
                    className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-600 outline-none"
                />
                {hasQuery && (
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

                {/* Divider */}
                <span className="h-5 w-px shrink-0 bg-zinc-800" aria-hidden="true" />

                {/* Inline Asset Type Selector */}
                <ZantheaContextMenu
                    open={selectorOpen}
                    onOpenChange={setSelectorOpen}
                    align="right"
                    width="w-40"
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
                  {TYPE_FILTERS.map((type, i) => (
                      <button
                          key={type}
                          onClick={() => handleTypeSelect(type)}
                          className={`zanthea-context-item relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-ui transition-colors duration-150 ${
                              activeType === type
                                  ? "text-zinc-100"
                                  : "text-zinc-500 hover:text-zinc-200"
                          }`}
                          style={{ animation: `dropdownItemIn 180ms ease-out ${i * 25}ms both` }}
                      >
                        {activeType === type && (
                            <span className="zanthea-context-item-active absolute inset-0 rounded-lg bg-gradient-to-r from-[#AB8A5D]/15 to-transparent" />
                        )}
                        <span className="relative flex items-center gap-2">{type}</span>
                      </button>
                  ))}
                </ZantheaContextMenu>

                <ZantheaTooltip content="Search">
                  <button
                      onClick={handleSubmitLocal}
                      disabled={!hasQuery || isLoading}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#AB8A5D]/40 bg-[#AB8A5D]/10 text-[#AB8A5D] transition-all duration-150 hover:border-[#AB8A5D]/60 hover:bg-[#AB8A5D]/20 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
                      aria-label="Submit search"
                      type="button"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                </ZantheaTooltip>
              </div>
            </div>

            {/* Results Surface */}
            {showResults && (
                <div className="w-full zanthea-modal-surface rounded-2xl border border-zinc-700/50 shadow-[0_8px_30px_-8px_rgba(0,0,0,0.5)] overflow-hidden max-h-[55vh] grid grid-rows-[auto_1fr]">
                  {/* Header strip */}
                  <div className="flex items-center justify-between border-b border-zinc-800/50 px-4 py-2.5">
                <span className="text-[11px] font-ui text-zinc-500">
                  {isLoading
                      ? "Searching…"
                      : `${filteredResults.length} result${filteredResults.length !== 1 ? "s" : ""}`}
                </span>
                    {activeType !== "All" && (
                        <span className="rounded-full border border-[#AB8A5D]/30 bg-[#AB8A5D]/10 px-2 py-0.5 text-[10px] font-ui text-[#AB8A5D]">
                  {activeType}
                </span>
                    )}
                  </div>

                  {/* Results List */}
                  <OverlayScroll scrollerRef={scrollerRef} className="h-full min-h-0">
                    {localError && (
                        <div className="flex flex-col items-center justify-center py-8 text-red-400">
                          <p className="text-sm font-ui">{localError}</p>
                          <button
                              onClick={() => setLocalError(null)}
                              className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs font-ui text-red-300 transition-colors hover:bg-red-500/20"
                          >
                            Retry
                          </button>
                        </div>
                    )}
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-14 text-zinc-600">
                          <LoadingState />
                        </div>
                    ) : filteredResults.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-14 text-zinc-600">
                          <Search className="h-8 w-8 mb-3 opacity-40" />
                          <p className="text-sm font-ui">No matches found</p>
                          <p className="text-xs text-zinc-700 mt-1">Try another term</p>
                        </div>
                    ) : (
                        filteredResults.map((asset, idx) => {
                          const identity = formatAssetIdentity({
                            ticker: asset.ticker,
                            name: asset.name,
                            asset_type: asset.type,
                            type: asset.type,
                            exchange: asset.exchange,
                          });

                          return (
                              <div
                                  key={`${getAssetIdentityKey(asset)}-${searchVersion}`}
                                  style={{
                                    animation: `searchResultIn 250ms cubic-bezier(0.22,1,0.36,1) ${idx * 30}ms both`,
                                  }}
                                  className="relative"
                              >
                                <button
                                    onClick={() => handleRowClick(asset)}
                                    disabled={assetLoading && loadingAssetKey !== getAssetIdentityKey(asset)}
                                    className={`flex w-full items-center gap-4 px-5 py-3.5 text-left transition-all duration-150 border-l-2 ${
                                        idx === activeIndex
                                            ? `${getAssetTypeIndicatorColor(asset.type)} ${getAssetTypeSelectedClasses(asset.type)}`
                                            : "border-l-transparent"
                                    } ${getAssetTypeHoverClasses(asset.type)} ${loadingAssetKey === getAssetIdentityKey(asset) ? "opacity-70" : ""}`}
                                >
                                  <div className="shrink-0">
                                    <AssetLogo asset={{ ticker: asset.ticker, name: asset.name, asset_type: asset.type, logo_url: asset.logo_url } as any} size={32} />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <div className="truncate text-sm font-medium text-zinc-100">{identity.primary}</div>
                                      <span
                                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-mono ${
                                              TYPE_COLORS[asset.type] || TYPE_COLORS.Other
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
                                          className={`h-4 w-4 transition-opacity duration-150 ${isWatched(asset) ? "hover:opacity-90" : ""}`}
                                          style={
                                            isWatched(asset)
                                                ? { color: getAssetTypeColorHex(asset.type), fill: getAssetTypeColorHex(asset.type) }
                                                : undefined
                                          }
                                      />
                                    </button>
                                )}
                              </div>
                          );
                        })
                    )}
                  </OverlayScroll>
                </div>
            )}
          </div>
        </div>
      </PageShell>
  );
}