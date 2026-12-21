import { useState, useEffect } from "react";
import { getAssetCatalog, searchAssets } from "@/api/assets";
import { api } from "@/api/client";
import type { AssetRef } from "@/types";

interface AssetLogoProps {
  asset: AssetRef;
  size?: number;
  className?: string;
  shape?: "circle" | "square";
}

export function FallbackAvatar({ asset, size = 32, className = "", shape = "circle" }: AssetLogoProps & { shape?: "circle" | "square" }) {
  const initials = asset.name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const radius = shape === "square" ? "rounded-[11px]" : "rounded-full";
  const getFallbackContent = () => {
    switch (asset.asset_type) {
      case "Stock":
      case "ETF":
        return (
          <div className="flex items-center justify-center w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-700 dark:to-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
            <span style={{ fontSize: size * 0.4 }}>{initials}</span>
          </div>
        );

      case "Crypto":
        return (
          <div className="flex items-center justify-center w-full h-full bg-gradient-to-br from-amber-100 to-orange-200 dark:from-amber-900/30 dark:to-orange-900/30 text-amber-700 dark:text-amber-400">
            <svg
              width={size * 0.5}
              height={size * 0.5}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 6v12M8 10l4-4 4 4M8 14l4 4 4-4" />
            </svg>
          </div>
        );

      case "Commodity":
        const commodityIcon = getCommodityIcon(asset.ticker, size);
        if (commodityIcon) {
          return commodityIcon;
        }
        return (
          <div className="flex items-center justify-center w-full h-full bg-gradient-to-br from-yellow-100 to-yellow-200 dark:from-yellow-900/30 dark:to-yellow-800/30 text-yellow-700 dark:text-yellow-400">
            <svg
              width={size * 0.5}
              height={size * 0.5}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
          </div>
        );

      default:
        return (
          <div className="flex items-center justify-center w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-700 dark:to-slate-800 text-slate-600 dark:text-slate-300">
            <span style={{ fontSize: size * 0.4 }}>?</span>
          </div>
        );
    }
  };

  return (
    <div
      className={`${radius} overflow-hidden flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      {getFallbackContent()}
    </div>
  );
  }

function getCommodityIcon(ticker: string, size: number) {
  const iconSize = size * 0.5;
  const iconClass = "flex items-center justify-center w-full h-full";

  switch (ticker.toUpperCase()) {
    case "XAU":
      return (
        <div className={`${iconClass} bg-gradient-to-br from-yellow-300 to-amber-500 dark:from-yellow-600 dark:to-amber-800 text-yellow-900 dark:text-yellow-100`}>
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="8" width="16" height="8" rx="1" />
            <rect x="6" y="6" width="12" height="2" rx="1" />
            <rect x="6" y="16" width="12" height="2" rx="1" />
          </svg>
        </div>
      );

    case "XAG":
      return (
        <div className={`${iconClass} bg-gradient-to-br from-slate-200 to-slate-400 dark:from-slate-500 dark:to-slate-700 text-slate-700 dark:text-slate-200`}>
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="8" width="16" height="8" rx="1" />
            <rect x="6" y="6" width="12" height="2" rx="1" />
            <rect x="6" y="16" width="12" height="2" rx="1" />
          </svg>
        </div>
      );

    case "WTI":
    case "BRENT":
      return (
        <div className={`${iconClass} bg-gradient-to-br from-amber-800 to-stone-900 dark:from-stone-700 dark:to-stone-900 text-amber-100 dark:text-stone-200`}>
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L8 6H16L12 2Z" />
            <rect x="8" y="6" width="8" height="14" rx="1" />
            <rect x="6" y="20" width="12" height="2" rx="1" />
          </svg>
        </div>
      );

    case "NATGAS":
    case "NG":
      return (
        <div className={`${iconClass} bg-gradient-to-br from-blue-400 to-cyan-500 dark:from-blue-600 dark:to-cyan-700 text-blue-900 dark:text-cyan-100`}>
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C8 2 6 6 6 10C6 14 8 16 8 18H16C16 16 18 14 18 10C18 6 16 2 12 2Z" />
            <path d="M8 18C8 20 10 22 12 22C14 22 16 20 16 18" />
          </svg>
        </div>
      );

    case "HG":
      return (
        <div className={`${iconClass} bg-gradient-to-br from-orange-400 to-orange-600 dark:from-orange-700 dark:to-orange-900 text-orange-900 dark:text-orange-100`}>
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="8" width="16" height="8" rx="1" />
            <rect x="6" y="6" width="12" height="2" rx="1" />
            <rect x="6" y="16" width="12" height="2" rx="1" />
          </svg>
        </div>
      );

    default:
      return null;
  }
}

// One generic, app-wide source of truth for asset logos: the shared asset
// catalog. When a caller doesn't supply a logo_url, we resolve it from the
// catalog by symbol — no asset-type or per-ticker special-casing.
let catalogLogos: Map<string, string> | null = null;
let catalogLogosPromise: Promise<Map<string, string>> | null = null;

// Secondary per-ticker cache: the catalog does not always carry logos for
// Stock/ETF/Commodity assets (Finnhub's catalog has logo_url: None). When a
// ticker is missing from the catalog, we ask the search endpoint once, which
// enriches those asset classes via Logo.dev. Results are cached so we never
// issue duplicate search requests for the same ticker.
let searchLogoCache: Map<string, string | null> | null = null;
let searchLogoPromises: Map<string, Promise<string | null>> | null = null;

function getSearchLogoCache(): Map<string, string | null> {
    if (!searchLogoCache) searchLogoCache = new Map();
    if (!searchLogoPromises) searchLogoPromises = new Map();
    return searchLogoCache;
}

async function resolveFromSearch(ticker: string): Promise<string | null> {
    const cache = getSearchLogoCache();
    if (cache.has(ticker)) return cache.get(ticker)!;
    if (!searchLogoPromises) searchLogoPromises = new Map();
    if (searchLogoPromises!.has(ticker)) return searchLogoPromises!.get(ticker)!;

    const promise = searchAssets(ticker)
        .then((results) => {
            const match = results.find(
                (r) => (r.ticker ?? r.symbol).toLowerCase() === ticker.toLowerCase() && r.logo_url,
            );
            const url = match?.logo_url ?? null;
            cache.set(ticker, url);
            return url;
        })
        .catch(() => {
            cache.set(ticker, null);
            return null;
        })
        .finally(() => {
            searchLogoPromises!.delete(ticker);
        });

    searchLogoPromises!.set(ticker, promise);
    return promise;
}

function loadCatalogLogos(): Promise<Map<string, string>> {
  if (catalogLogos) return Promise.resolve(catalogLogos);
  if (!catalogLogosPromise) {
    catalogLogosPromise = getAssetCatalog()
        .then((assets) => {
          const map = new Map<string, string>();
          for (const a of assets) {
            const key = a.symbol.toLowerCase();
            if (a.logo_url && !map.has(key)) map.set(key, a.logo_url);
          }
          catalogLogos = map;
          return map;
        })
        .catch(() => {
          catalogLogosPromise = null;
          return new Map<string, string>();
        });
  }
  return catalogLogosPromise;
}

async function resolveLogoUrl(ticker: string): Promise<string | null> {
    // 1. Check the shared catalog (crypto + any assets that already have logos)
    const catalog = await loadCatalogLogos();
    const catalogHit = catalog.get(ticker.toLowerCase());
    if (catalogHit) return catalogHit;

    // 2. Fallback: targeted search, which enriches Stock/ETF/Commodity via Logo.dev
    return resolveFromSearch(ticker);
}

const logoBlobCache = new Map<string, string | null>();
const logoBlobPromises = new Map<string, Promise<string | null>>();

async function fetchLogoBlob(relativePath: string): Promise<string | null> {
  if (logoBlobCache.has(relativePath)) return logoBlobCache.get(relativePath) ?? null;
  if (logoBlobPromises.has(relativePath)) return logoBlobPromises.get(relativePath)!;

  const promise = (async () => {
    try {
      const response = await api.getRaw(relativePath);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      logoBlobCache.set(relativePath, url);
      return url;
    } catch {
      logoBlobCache.set(relativePath, null);
      return null;
    } finally {
      logoBlobPromises.delete(relativePath);
    }
  })();

  logoBlobPromises.set(relativePath, promise);
  return promise;
}

export function AssetLogo({ asset, size = 32, className = "", shape = "circle" }: AssetLogoProps) {
  const [imageError, setImageError] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(asset.logo_url ?? null);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (asset.logo_url) {
      setLogoUrl(asset.logo_url);
      return;
    }
    let cancelled = false;
    resolveLogoUrl(asset.ticker).then((url) => {
      if (!cancelled) setLogoUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [asset.logo_url, asset.ticker]);

  useEffect(() => {
    if (!logoUrl) {
      setResolvedSrc(null);
      return;
    }
    if (logoUrl.startsWith("http://") || logoUrl.startsWith("https://")) {
      setResolvedSrc(logoUrl);
      return;
    }
    let cancelled = false;
    fetchLogoBlob(logoUrl).then((url) => {
      if (!cancelled) setResolvedSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);

  const radius = shape === "square" ? "rounded-[11px]" : "rounded-full";

  if (resolvedSrc && !imageError) {
    return (
      <img
        src={resolvedSrc}
        alt={asset.name || asset.ticker}
        width={size}
        height={size}
        loading="lazy"
        className={`${radius} object-cover`}
        onError={() => setImageError(true)}
      />
    );
  }

  return <FallbackAvatar asset={asset} size={size} className={className} shape={shape} />;
}
