import {
  searchAssets as apiSearchAssets,
  getAssetCatalog,
  getAssetDetails as apiGetAssetDetails,
  fetchAssetLookup as apiFetchAssetLookup,
  getAssetHistory as apiGetAssetHistory,
  type AssetSearchResult,
  type AssetDetailsResponse,
} from "@/api/assets";
import {
  getPositions as apiGetPositions,
  listPortfolios as apiListPortfolios,
} from "@/api/portfolios";
import type {
  AssetDetails,
  TimeRange,
  ChartPoint,
  WatchlistItem,
  Candle,
} from "@/types";
import type { CurrencyCode } from "@/api/assets";
import type { SearchableAsset } from "@/types";
import { ApiError } from "@/api/client";
import { normalizeError } from "@/lib/appError";
import { normalizeDisplayName, normalizeExchange } from "@/lib/utils";

const NOTIFIED_CODES = new Set<string>();
const NOTIFICATION_COOLDOWN_MS = 5000;

export function handleMarketDataError(
  error: unknown,
  showNotification: (
    type: "success" | "error" | "info",
    message: string,
  ) => void,
) {
  if (!(error instanceof ApiError)) return;
  const code = error.code;
  if (
    code !== "PROVIDER_QUOTA_EXHAUSTED" &&
    code !== "PROVIDER_RATE_LIMITED" &&
    code !== "MARKET_DATA_UNAVAILABLE"
  ) {
    return;
  }
  if (NOTIFIED_CODES.has(code)) return;
  NOTIFIED_CODES.add(code);
  setTimeout(() => NOTIFIED_CODES.delete(code), NOTIFICATION_COOLDOWN_MS);

  const norm = normalizeError(error, { operation: "load market data" });
  showNotification("error", norm.userMessage);
}

export { getTimeRanges, getInitialRange } from "@/types";

function normalizeAssetType(
  value: string | undefined,
): "Crypto" | "Stock" | "ETF" | "Commodity" | "Other" {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  switch (normalized) {
    case "stock":
      return "Stock";
    case "etf":
      return "ETF";
    case "crypto":
      return "Crypto";
    case "commodity":
      return "Commodity";
    case "other":
      return "Other";
    default:
      return "Other";
  }
}

export { normalizeAssetType };

export function getHistoryCacheKey(ticker: string, range: TimeRange): string {
  return `${ticker}:${range}`;
}

const pendingHistoryRequests = new Map<string, Promise<ChartPoint[]>>();
const pendingRequests = new Map<string, Promise<any>>();
let catalogCache: { data: SearchableAsset[]; ts: number } | null = null;
const CATALOG_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Shared cache for AssetDetails so that MetaModal results can hydrate Watchlist cards.
const assetDetailsCache = new Map<string, AssetDetails>();
const ASSET_DETAILS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Shared chart cache so that reconciliation and WatchlistCard share history data.
export const CHART_CACHE = new Map<string, ChartPoint[]>();
const CHART_CACHE_MAX_ENTRIES = 500;
const _chartCacheSet = CHART_CACHE.set.bind(CHART_CACHE);
const _chartCacheGet = CHART_CACHE.get.bind(CHART_CACHE);
const _chartCacheHas = CHART_CACHE.has.bind(CHART_CACHE);
CHART_CACHE.get = (key: string) => {
  if (!_chartCacheHas(key)) return undefined;
  const value = _chartCacheGet(key)!;
  // update recency
  CHART_CACHE.delete(key);
  _chartCacheSet(key, value);
  return value;
};
CHART_CACHE.set = (key: string, value: ChartPoint[]) => {
  if (CHART_CACHE.has(key)) {
    CHART_CACHE.delete(key);
  }
  const result = _chartCacheSet(key, value);
  while (CHART_CACHE.size > CHART_CACHE_MAX_ENTRIES) {
    const oldest = CHART_CACHE.keys().next().value;
    if (oldest === undefined) break;
    CHART_CACHE.delete(oldest);
  }
  return result;
};
let chartRevision = 0;

export function getCachedAssetDetails(key: string): AssetDetails | undefined {
  const entry = assetDetailsCache.get(key);
  if (
    entry &&
    Date.now() - (entry as any)._cachedAt < ASSET_DETAILS_CACHE_TTL
  ) {
    return entry;
  }
  if (entry) {
    const age = Date.now() - (entry as any)._cachedAt;
    console.log("[ASSET_DETAILS_CACHE_DIAG]", {
      phase: "natural_expiration",
      cacheKey: key,
      entryExisted: true,
      entryAgeMs: age,
      ttlMs: ASSET_DETAILS_CACHE_TTL,
      expired: age >= ASSET_DETAILS_CACHE_TTL,
      outcome: "miss",
    });
    assetDetailsCache.delete(key);
    return undefined;
  }
  console.log("[ASSET_DETAILS_CACHE_DIAG]", {
    phase: "cache_miss_no_entry",
    cacheKey: key,
    entryExisted: false,
    outcome: "miss",
  });
  return undefined;
}

export function invalidateAssetDetailsCache(key: string): void {
  assetDetailsCache.delete(key);
}

export function clearAssetDetailsCache(): void {
  assetDetailsCache.clear();
}

export function setAssetDetailsCache(key: string, details: AssetDetails): void {
  (details as any)._cachedAt = Date.now();
  assetDetailsCache.set(key, details);
}

export function clearWatchlistChartCache() {
  CHART_CACHE.clear();
}

export function bumpChartRevision() {
  chartRevision++;
}

export function clearPendingRequests() {
  pendingHistoryRequests.clear();
  pendingRequests.clear();
  pendingSearchRequests.clear();
  pendingHistoryEntries.clear();
}

function findCachedAssetDetails(
  symbol: string,
  provider: string,
  providerId: string,
  assetType: string,
): AssetDetails | undefined {
  for (const [key, details] of assetDetailsCache.entries()) {
    if (key.startsWith(`${symbol}:${provider}:${providerId}:${assetType}:`)) {
      if (Date.now() - (details as any)._cachedAt < ASSET_DETAILS_CACHE_TTL) {
        return details;
      }
      assetDetailsCache.delete(key);
    }
  }
  return undefined;
}

function toSearchableAsset(asset: AssetSearchResult): SearchableAsset {
  const ticker = asset.symbol ?? asset.ticker;
  const rawName = asset.name || ticker;
  const isJustTicker =
    rawName.trim().toUpperCase() === ticker.toUpperCase() &&
    rawName.trim().length > 0;
  const name = isJustTicker ? ticker : normalizeDisplayName(rawName);

  const result: SearchableAsset = {
    id: asset.id,
    ticker,
    name,
    type: normalizeAssetType(asset.asset_type ?? asset.assetType),
    exchange: normalizeExchange(asset.exchange) || "",
    price: 0,
    change24h: 0,
    logo_url: asset.logo_url,
    provider: asset.provider,
    providerId: asset.providerId ?? asset.provider_id,
  };
  return result;
}

function isValidSearchResult(result: SearchableAsset): boolean {
  if (
    !result.ticker ||
    !result.name ||
    !result.provider ||
    !result.providerId
  ) {
    return false;
  }
  const validTypes = ["Stock", "ETF", "Crypto", "Commodity", "Other"];
  if (!validTypes.includes(result.type)) {
    return false;
  }
  return true;
}

interface PendingSearchEntry {
  promise: Promise<SearchableAsset[]>;
  controller: AbortController;
  consumers: number;
}

const pendingSearchRequests = new Map<string, PendingSearchEntry>();

export function searchAssets(
  query: string,
  signal?: AbortSignal,
): Promise<SearchableAsset[]> {
  const key = `search:${query}`;
  let entry = pendingSearchRequests.get(key);

  if (!entry) {
    const controller = new AbortController();
    const promise = apiSearchAssets(query, controller.signal)
      .then((results) => {
        const mapped = results.map((asset) => {
          const searchable = toSearchableAsset(asset);
          const cached = findCachedAssetDetails(
            searchable.ticker,
            searchable.provider || "",
            searchable.providerId || "",
            searchable.type,
          );
          if (cached) {
            return {
              ...searchable,
              name: cached.asset.name,
              logo_url: cached.asset.logo_url ?? searchable.logo_url,
            };
          }
          return searchable;
        });
        const valid = mapped.filter(isValidSearchResult);
        if (mapped.length !== valid.length) {
          // keep behavior
        }
        return valid;
      })
      .catch((err) => {
        throw err;
      })
      .finally(() => {
        pendingSearchRequests.delete(key);
      });

    entry = { promise, controller, consumers: 0 };
    pendingSearchRequests.set(key, entry);
  }
  entry.consumers += 1;

  const unregister = () => {
    if (entry.consumers > 0) {
      entry.consumers -= 1;
    }
    if (entry.consumers <= 0) {
      entry.controller.abort();
    }
  };

  if (signal) {
    if (signal.aborted) {
      unregister();
    } else {
      const onAbort = () => unregister();
      signal.addEventListener("abort", onAbort, { once: true });
      entry.promise.finally(() => {
        signal.removeEventListener("abort", onAbort);
      }).catch(() => {});
    }
  }

  return entry.promise;
}

export async function searchHeldAssets(): Promise<SearchableAsset[]> {
  console.log("[HELD-ASSETS] searchHeldAssets ENTER");
  if (catalogCache && Date.now() - catalogCache.ts < CATALOG_CACHE_TTL) {
    console.log(
      "[HELD-ASSETS] catalog cache HIT count=",
      catalogCache.data.length,
    );
    return catalogCache.data;
  }
  console.log("[HELD-ASSETS] catalog cache MISS");

  const key = "search:held";
  const existing = pendingRequests.get(key);
  if (existing) {
    console.log("[CACHE HIT] searchHeldAssets", key);
    return existing as Promise<SearchableAsset[]>;
  }
  console.log("[CACHE MISS] searchHeldAssets", key);

  let portfolioId: number;
  try {
    const portfolios = await apiListPortfolios();
    if (portfolios.length === 0) {
      return [];
    }
    portfolioId = portfolios[0].id;
  } catch (err) {
    console.error("[HELD-ASSETS] failed to load portfolios:", err);
    return [];
  }

  const promise = apiGetPositions(portfolioId)
    .then((positions) => {
      console.log("returned search_held_assets");
      console.log(
        "[HELD-ASSETS] searchHeldAssets RETURN positions.len()=",
        positions.length,
      );
      const mapped = positions.map((p) => ({
        id: p.asset_id,
        ticker: p.symbol,
        name: p.name,
        type: p.asset_type as SearchableAsset["type"],
        exchange: normalizeExchange(p.exchange) || "",
        price: p.current_price ?? 0,
        change24h: 0,
        logo_url: p.logo_url ?? null,
        provider: "",
        providerId: "",
      }));
      catalogCache = { data: mapped, ts: Date.now() };
      return mapped;
    })
    .catch((err) => {
      console.error("search_held_assets", err);
      throw err;
    })
    .finally(() => {
      pendingRequests.delete(key);
    });

  pendingRequests.set(key, promise);
  return promise;
}

export async function refreshRegistry(): Promise<number> {
  console.log("invoke refresh_registry");
  return getAssetCatalog()
    .then((result) => {
      console.log("returned refresh_registry");
      return result.length;
    })
    .catch((err) => {
      console.error("refresh_registry", err);
      throw err;
    });
}

export async function getAsset(
  ticker: string,
): Promise<SearchableAsset | undefined> {
  try {
    const lookup = await apiFetchAssetLookup(ticker);
    if (!lookup) return undefined;
    return {
      id: lookup.id,
      ticker: lookup.symbol,
      name: lookup.name,
      type: (lookup.asset_type as SearchableAsset["type"]) ?? "Other",
      exchange: lookup.exchange ?? "",
      price: 0,
      change24h: 0,
      logo_url: null,
      provider: lookup.provider,
      providerId: lookup.provider_id,
    };
  } catch {
    return undefined;
  }
}

export async function upsertAsset(asset: {
  ticker: string;
  name: string;
  assetType: SearchableAsset["type"];
  exchange: string;
}): Promise<void> {
  // No asset upsert endpoint in the HTTP API yet.
  console.log("upsertAsset: no backend endpoint, skipping", asset);
}

export async function refreshMarketSnapshot(snapshot: {
  assetId: string;
  currentPrice?: number;
  previousClose?: number;
  marketCap?: number;
  volume?: number;
  ath?: number;
  atl?: number;
  beta?: number;
  peRatio?: number;
}): Promise<void> {
  // No market snapshot endpoint in the HTTP API yet.
  console.log("refreshMarketSnapshot: no backend endpoint, skipping", snapshot);
}

export function candlesToChartPoints(candles: Candle[]): ChartPoint[] {
  return candles.map((c) => ({ date: c.timestamp, value: c.close }));
}

/**
 * Resolves the backend `asset_type` value from either a SearchableAsset
 * (which uses `type`) or a WatchlistItem/AssetDetails (which uses `asset_type`).
 */
function resolveAssetType(asset: AssetLike): string | undefined {
  if ("asset_type" in asset && asset.asset_type) {
    return asset.asset_type;
  }
  if ("assetType" in asset && asset.assetType) {
    return asset.assetType;
  }
  if ("type" in asset && asset.type) {
    return asset.type;
  }
  return undefined;
}

export type AssetLike = (
  | SearchableAsset
  | WatchlistItem
  | AssetDetails
  | {
      ticker: string;
      asset_type?: string;
    }
) & {
  assetType?: string;
  type?: string;
  provider?: string;
  provider_id?: string;
};

export async function getAssetDetails(
  symbol: string,
  id: number | null | undefined,
  range: string,
  provider?: string,
  providerId?: string,
  assetType?: string,
  assetName?: string,
  forceRefresh: boolean = false,
  signal?: AbortSignal,
): Promise<AssetDetails | null> {
  try {
    const resolvedProvider = provider || "";
    const resolvedProviderId = providerId || "";
    const resolvedAssetType = assetType || "";

    const cacheKey = `${symbol}:${resolvedProvider}:${resolvedProviderId}:${resolvedAssetType}:${range}`;

    if (forceRefresh) {
      const existing = assetDetailsCache.get(cacheKey);
      console.log("[ASSET_DETAILS_CACHE_DIAG]", {
        phase: "forced_invalidation",
        cacheKey,
        forceRefresh,
        entryExisted: !!existing,
        entryAgeMs: existing ? (Date.now() - (existing as any)._cachedAt) : null,
      });
      invalidateAssetDetailsCache(cacheKey);
    }

    const cached = getCachedAssetDetails(cacheKey);
    if (cached) {
      console.log("[ASSET_DETAILS_CACHE_DIAG]", {
        phase: "cache_hit",
        cacheKey,
        forceRefresh,
        entryAgeMs: Date.now() - (cached as any)._cachedAt,
        outcome: "hit",
      });
      return cached;
    }
    console.log("[ASSET_DETAILS_CACHE_DIAG]", {
      phase: "cache_miss",
      cacheKey,
      forceRefresh,
      entryExistedBeforeInvalidate: false,
      outcome: "miss",
    });

    // Shared in-flight deduplication with consumer counting.
    if (forceRefresh) {
      const existing = pendingDetailsRequests.get(cacheKey);
      if (existing) {
        existing.controller.abort();
        pendingDetailsRequests.delete(cacheKey);
      }
    }

    let entry = pendingDetailsRequests.get(cacheKey);
    if (!entry) {
      const controller = new AbortController();
      const promise = apiGetAssetDetails(
        symbol,
        id,
        resolvedProvider,
        resolvedProviderId,
        resolvedAssetType,
        range,
        assetName,
        controller.signal,
      )
        .then((r) => {
          if (r === null) {
            return null as AssetDetails | null;
          }
          const adapted = adaptAssetDetails(r);
          if (adapted) {
            setAssetDetailsCache(cacheKey, adapted);
          }
          return adapted;
        })
        .catch((err) => {
          if (controller.signal.aborted) {
            throw err;
          }
          console.error("get_asset_details", err);
          throw err;
        })
        .finally(() => {
          pendingDetailsRequests.delete(cacheKey);
        });

      entry = { promise, controller, consumers: 0 };
      pendingDetailsRequests.set(cacheKey, entry);
    }

    entry.consumers += 1;

    const unregister = () => {
      if (entry!.consumers > 0) entry!.consumers -= 1;
      if (entry!.consumers <= 0) {
        entry!.controller.abort();
      }
    };

    if (signal) {
      if (signal.aborted) {
        unregister();
      } else {
        const onAbort = () => unregister();
        signal.addEventListener("abort", onAbort, { once: true });
        entry.promise.finally(() => {
          signal.removeEventListener("abort", onAbort);
        }).catch(() => {});
      }
    }

    return entry.promise.catch((err) => {
      if (entry!.controller.signal.aborted) {
        throw err;
      }
      console.error("[details-error]", err);
      return null;
    });
  } catch (err) {
    console.error("[details-error]", err);
    return null;
  }
}

function deriveCoinGeckoQuoteValues(
  provider: string | undefined,
  price: number | null | undefined,
  changePercent: number | null | undefined,
): { previous_close: number | null; day_change: number | null } {
  if (provider !== "CoinGecko") {
    return { previous_close: null, day_change: null };
  }
  const currentPrice = price;
  const pct = changePercent;
  if (
    currentPrice == null ||
    pct == null ||
    !isFinite(currentPrice) ||
    !isFinite(pct) ||
    currentPrice <= 0.0
  ) {
    return { previous_close: null, day_change: null };
  }
  const denominator = 1.0 + pct / 100.0;
  if (denominator === 0.0) {
    return { previous_close: null, day_change: null };
  }
  const previous_close = currentPrice / denominator;
  const day_change = currentPrice - previous_close;
  return { previous_close, day_change };
}

export function adaptAssetDetails(
  backend: AssetDetailsResponse | null,
): AssetDetails | null {
  if (!backend) return null;

  const candles = backend.candles ?? [];
  const asset = backend.asset;
  const quote = backend.quote;

  const result: AssetDetails = {
    asset: {
      id: asset.id,
      ticker: asset.symbol,
      name: asset.name,
      asset_type: normalizeAssetType(asset.asset_type),
      exchange: normalizeExchange(asset.exchange) || "",
      currency: (asset.currency ??
        backend.currency ??
        null) as CurrencyCode | null,
      provider: asset.provider,
      providerId: asset.provider_id ?? asset.providerId,
      provider_id: asset.provider_id,
      logo_url: asset.logo_url,
    },
    quote: quote
      ? {
          asset_id: quote.asset_id,
          price: quote.price ?? null,
          change_percent: quote.change_percent,
          market_cap: quote.market_cap ?? null,
          market_cap_currency: (quote.market_cap_currency ??
            null) as CurrencyCode | null,
          volume: quote.volume ?? null,
          currency: quote.currency ?? null,
          unit: quote.unit,
          volume_currency: quote.volume_currency ?? null,
          timestamp: new Date().toISOString(),
        }
      : undefined,
    candles: candles.map((c) => ({
      asset_id: c.asset_id ?? null,
      timestamp: c.date,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
    })),
    ticker: asset.symbol,
    name: asset.name,
    asset_type: normalizeAssetType(asset.asset_type),
    exchange: normalizeExchange(asset.exchange) || "",
    provider: asset.provider,
    providerId: asset.provider_id ?? asset.providerId,
    provider_id: asset.provider_id,
    currency: (asset.currency ??
      backend.currency ??
      null) as CurrencyCode | null,
    price_currency: (asset.currency ??
      backend.currency ??
      null) as CurrencyCode | null,
    unit: backend.unit,
    volume_currency: (backend.volume_currency ?? null) as CurrencyCode | null,
    current_price: quote?.price ?? null,
    previous_close: backend.previous_close ?? null,
    market_cap: quote?.market_cap ?? null,
    market_cap_currency: (quote?.market_cap_currency ??
      null) as CurrencyCode | null,
    volume: quote?.volume ?? null,
    ath: backend.ath,
    atl: backend.atl,
    week_52_high: backend.week_52_high,
    week_52_low: backend.week_52_low,
    beta: backend.beta,
    pe_ratio: backend.pe_ratio,
    eps: backend.eps ?? null,
    dividend_yield: backend.dividend_yield ?? null,
    shares_outstanding: backend.shares_outstanding ?? null,
    forward_pe: backend.forward_pe ?? null,
    ev_revenue: backend.ev_revenue ?? null,
    ev_ebitda: backend.ev_ebitda ?? null,
    gross_margin: backend.gross_margin ?? null,
    operating_margin: backend.operating_margin ?? null,
    net_profit_margin: backend.net_profit_margin ?? null,
    revenue_growth_yoy: backend.revenue_growth_yoy ?? null,
    eps_growth_yoy: backend.eps_growth_yoy ?? null,
    current_ratio: backend.current_ratio ?? null,
    debt_equity_ratio: backend.debt_equity_ratio ?? null,
    updated_at: null,
    day_change: deriveCoinGeckoQuoteValues(
      asset.provider,
      quote?.price,
      quote?.change_percent,
    ).day_change,
    day_change_percent: quote?.change_percent ?? null,
    accent_color: undefined,
    logo_url: asset.logo_url,
    performance_1d: null,
    performance_1w: backend.performance_1w ?? null,
    performance_1m: backend.performance_1m ?? null,
    performance_3m: backend.performance_3m ?? null,
    performance_6m: backend.performance_6m ?? null,
    performance_ytd: backend.performance_ytd ?? null,
    performance_1y: backend.performance_1y ?? null,
    revenue: null,
    net_income: null,
    free_cash_flow: null,
    debt_equity: null,
    roe: null,
    sector: backend.sector,
    industry: backend.industry,
    country: backend.country,
    employees: null,
    founded_year: null,
    ceo: null,
    market_rank: backend.market_cap_rank,
    circulating_supply: backend.circulating_supply,
    max_supply: backend.max_supply,
    fully_diluted_valuation: backend.fdv,
    category: null,
    launch_date: null,
    fdv: backend.fdv,
    market_cap_rank: backend.market_cap_rank,
    total_supply: backend.total_supply,
    genesis_date: backend.genesis_date,
    ipo_date: backend.ipo_date,
    categories: backend.categories,
    hashing_algorithm: backend.hashing_algorithm,
  };

  console.log("[TRACE B] details.candles.length=" + result.candles.length);

  console.log("[METADATA TRACE]", {
    marketCap: result.market_cap,
    fdv: result.fdv,
    circulatingSupply: result.circulating_supply,
    marketCapRank: result.market_cap_rank,
    totalSupply: result.total_supply,
    maxSupply: result.max_supply,
    genesisDate: result.genesis_date,
    week52High: result.week_52_high,
    week52Low: result.week_52_low,
    beta: result.beta,
    ipoDate: result.ipo_date,
  });

  console.log("[FRONTEND HISTORY AUDIT]", {
    symbol: result.ticker,
    rawCandleCount: candles.length,
    mappedCandleCount: result.candles.length,
    firstRawCandle: candles.length > 0 ? JSON.stringify(candles[0]) : null,
    firstMappedCandle:
      result.candles.length > 0 ? JSON.stringify(result.candles[0]) : null,
    lastRawCandle:
      candles.length > 0 ? JSON.stringify(candles[candles.length - 1]) : null,
    lastMappedCandle:
      result.candles.length > 0
        ? JSON.stringify(result.candles[result.candles.length - 1])
        : null,
  });

  return result;
}

interface PendingHistoryEntry {
  promise: Promise<ChartPoint[]>;
  controller: AbortController;
  consumers: number;
}

const pendingHistoryEntries = new Map<string, PendingHistoryEntry>();

interface PendingDetailsEntry {
  promise: Promise<AssetDetails | null>;
  controller: AbortController;
  consumers: number;
}
const pendingDetailsRequests = new Map<string, PendingDetailsEntry>();

export function getAssetHistory(
  asset: AssetLike,
  range: TimeRange,
  signal?: AbortSignal,
): Promise<ChartPoint[]> {
  const provider = (asset as any).provider || "";
  const providerId = (asset as any).provider_id || "";
  const assetType = resolveAssetType(asset) ?? "";

  const key = `${asset.ticker}:${provider || ""}:${providerId || ""}:${assetType || ""}:${range}`;

  let entry = pendingHistoryEntries.get(key);
  if (!entry) {
    const controller = new AbortController();
    const promise = apiGetAssetHistory(
      asset.ticker,
      provider,
      providerId,
      assetType,
      range,
    )
      .then((points) => {
        return points.map((p) => ({ date: p.date, value: p.value }));
      })
      .catch((err) => {
        throw err;
      })
      .finally(() => {
        pendingHistoryEntries.delete(key);
      });

    entry = { promise, controller, consumers: 0 };
    pendingHistoryEntries.set(key, entry);
  }

  entry.consumers += 1;
  const unregister = () => {
    if (entry.consumers > 0) entry.consumers -= 1;
    if (entry.consumers <= 0) entry.controller.abort();
  };

  if (signal) {
    if (signal.aborted) {
      unregister();
    } else {
      const onAbort = () => unregister();
      signal.addEventListener("abort", onAbort, { once: true });
      entry.promise.finally(() => {
        signal.removeEventListener("abort", onAbort);
      }).catch(() => {});
    }
  }

  return entry.promise;
}
