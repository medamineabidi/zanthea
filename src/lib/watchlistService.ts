import type { Asset, AssetDetails, WatchlistItem } from "@/types";
import type { CurrencyCode } from "@/api/assets";
import { normalizeExchange } from "@/lib/utils";
import {
  hexToHue,
  pickColor,
} from "@/lib/allocationColorService";
import {
  listWatchlists,
  getWatchlistItems as apiGetWatchlistItems,
  addWatchlistAsset as apiAddWatchlistAsset,
  removeWatchlistAsset as apiRemoveWatchlistAsset,
} from "@/api/watchlists";
import { resolveAsset } from "@/api/assets";
import {
  getAssetDetails,
  getAssetHistory,
  getInitialRange,
  candlesToChartPoints,
  CHART_CACHE,
  bumpChartRevision,
  getCachedAssetDetails,
} from "@/lib/assetService";
import { calculateTrend } from "@/lib/trendEngine";
import { recordActivity } from "@/api/activity";

const COLOR_STORAGE_KEY = "watchlist-accent-colors";

let cachedCanonicalWatchlistId: number | null = null;

export async function getCanonicalWatchlistId(): Promise<number> {
  if (cachedCanonicalWatchlistId !== null) {
    return cachedCanonicalWatchlistId;
  }

  try {
    const watchlists = await listWatchlists();
    const defaultWatchlist = watchlists.find((w) => w.name === "Default Watchlist");
    const id = defaultWatchlist?.id ?? watchlists[0]?.id;
    if (!id) {
      throw new Error("No watchlist available");
    }
    cachedCanonicalWatchlistId = id;
    return id;
  } catch (err) {
    cachedCanonicalWatchlistId = null;
    throw err;
  }
}

export function resetCanonicalWatchlistIdCache(): void {
  cachedCanonicalWatchlistId = null;
}

export const invalidateCanonicalWatchlistId = resetCanonicalWatchlistIdCache;

function getStoredColors(): Record<string, string> {
  try {
    const raw = localStorage.getItem(COLOR_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore corrupt storage
  }
  return {};
}

function persistColors(colors: Record<string, string>) {
  try {
    localStorage.setItem(COLOR_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // ignore storage errors
  }
}

export function getAccentColor(ticker: string): string {
  const colors = getStoredColors();
  if (colors[ticker]) return colors[ticker];
  const assignedHues = Object.values(colors).map(hexToHue);
  const next = pickColor(assignedHues);
  persistColors({ ...colors, [ticker]: next });
  return next;
}

export function assetToWatchlistItem(asset: Asset): WatchlistItem {
  return {
     id: String(asset.id ?? 0),
    assetId: asset.id,
    ticker: asset.ticker,
    fullName: asset.name,
    name: asset.name,
    assetType: asset.asset_type as WatchlistItem["assetType"],
    currentPrice: null,
    dayGain: null,
    dayGainPercent: null,
    marketCap: null,
    volume: null,
    ath: null,
    atl: null,
    week_52_high: null,
    week_52_low: null,
    beta: null,
    peRatio: null,
    eps: null,
    fdv: null,
    fully_diluted_valuation: null,
    circulating_supply: null,
    total_supply: null,
    max_supply: null,
    market_rank: null,
    genesis_date: null,
    launch_date: null,
    sector: null,
    industry: null,
    country: null,
    ipo_date: null,
    shares_outstanding: null,
    performance_1w: null,
    performance_1m: null,
    performance_3m: null,
    performance_6m: null,
    performance_ytd: null,
    performance_1y: null,
    accentColor: getAccentColor(asset.ticker),
    currency: (asset.currency ?? null) as CurrencyCode | null,
    price_currency: (asset.currency ?? null) as CurrencyCode | null,
    unit: asset.unit ?? "Standard",
    logo_url: asset.logo_url ?? null,
    exchange: normalizeExchange(asset.exchange) ?? "",
    provider: asset.provider,
    providerId: asset.providerId,
    provider_id: asset.provider_id,
  };
}

export function enrichWatchlistItem(item: WatchlistItem, details: AssetDetails): WatchlistItem {
  const result = { ...item } as Record<string, any>;

  if (details.quote) {
    result.currentPrice = details.quote.price ?? null;
    result.dayGainPercent = details.quote.change_percent ?? null;
    result.marketCap = details.quote.market_cap ?? null;
    if (details.quote.price != null && details.quote.change_percent != null) {
      result.dayGain = details.quote.price * details.quote.change_percent / 100;
    } else {
      result.dayGain = null;
    }
  }

  if (details.asset) {
    result.fullName = details.asset.name;
    result.name = details.asset.name;
    result.assetType = details.asset.asset_type;
    result.asset_type = details.asset.asset_type;
    result.exchange = normalizeExchange(details.asset.exchange);
    result.logo_url = details.asset.logo_url ?? item.logo_url;
  }

  result.currency = details.currency ?? item.currency;
  result.price_currency = details.currency ?? item.price_currency;
  result.unit = details.unit ?? item.unit;

  result.ath = details.ath ?? null;
  result.atl = details.atl ?? null;
  result.week_52_high = details.week_52_high ?? null;
  result.week_52_low = details.week_52_low ?? null;
  result.beta = details.beta ?? null;
  result.peRatio = details.pe_ratio ?? null;
  result.eps = details.eps ?? null;
  result.fdv = details.fdv ?? null;
  result.fully_diluted_valuation = details.fully_diluted_valuation ?? null;
  result.circulating_supply = details.circulating_supply ?? null;
  result.total_supply = details.total_supply ?? null;
  result.max_supply = details.max_supply ?? null;
  result.market_rank = details.market_cap_rank ?? null;
  result.genesis_date = details.genesis_date ?? null;
  result.launch_date = details.launch_date ?? null;
  result.sector = details.sector ?? null;
  result.industry = details.industry ?? null;
  result.country = details.country ?? null;
  result.ipo_date = details.ipo_date ?? null;
  result.shares_outstanding = details.shares_outstanding ?? null;
  result.forward_pe = details.forward_pe ?? null;
  result.ev_revenue = details.ev_revenue ?? null;
  result.ev_ebitda = details.ev_ebitda ?? null;
  result.gross_margin = details.gross_margin ?? null;
  result.operating_margin = details.operating_margin ?? null;
  result.net_profit_margin = details.net_profit_margin ?? null;
  result.revenue_growth_yoy = details.revenue_growth_yoy ?? null;
  result.eps_growth_yoy = details.eps_growth_yoy ?? null;
  result.current_ratio = details.current_ratio ?? null;
  result.debt_equity_ratio = details.debt_equity_ratio ?? null;
  result.performance_1w = details.performance_1w ?? null;
  result.performance_1m = details.performance_1m ?? null;
  result.performance_3m = details.performance_3m ?? null;
  result.performance_6m = details.performance_6m ?? null;
  result.performance_ytd = details.performance_ytd ?? null;
  result.performance_1y = details.performance_1y ?? null;

  return result as WatchlistItem;
}

export function watchlistItemToAssetDetails(item: WatchlistItem): AssetDetails {
  const details: AssetDetails = {
    asset: {
      id: item.assetId ?? null,
      ticker: item.ticker,
      name: item.fullName,
      asset_type: item.assetType,
    exchange: normalizeExchange(item.exchange) || "",
      provider: item.provider,
      providerId: item.providerId || item.provider_id,
      provider_id: item.provider_id,
      logo_url: item.logo_url,
    },
    quote: item.currentPrice != null ? {
      asset_id: item.assetId ?? null,
      price: item.currentPrice,
      change_percent: item.dayGainPercent,
      market_cap: item.marketCap,
      market_cap_currency: null,
      volume: item.volume,
      currency: item.currency ?? null,
      unit: item.unit ?? "Standard",
      volume_currency: null,
      timestamp: new Date().toISOString(),
    } : undefined,
    candles: [],
    ticker: item.ticker,
    name: item.fullName,
    asset_type: item.assetType,
    exchange: normalizeExchange(item.exchange) || "",
    provider: item.provider,
    providerId: item.providerId || item.provider_id,
    provider_id: item.provider_id,
    currency: item.currency ?? null,
    price_currency: item.price_currency ?? null,
    unit: item.unit ?? "Standard",
    volume_currency: null,
    market_cap_currency: null,
    current_price: item.currentPrice,
    previous_close: null,
    market_cap: item.marketCap,
    volume: item.volume,
    ath: item.ath,
    atl: item.atl,
    week_52_high: item.week_52_high,
    week_52_low: item.week_52_low,
    beta: item.beta,
    pe_ratio: item.peRatio,
    eps: item.eps ?? null,
    dividend_yield: item.dividend_yield ?? null,
    shares_outstanding: item.shares_outstanding ?? null,
    forward_pe: item.forward_pe ?? null,
    ev_revenue: item.ev_revenue ?? null,
    ev_ebitda: item.ev_ebitda ?? null,
    gross_margin: item.gross_margin ?? null,
    operating_margin: item.operating_margin ?? null,
    net_profit_margin: item.net_profit_margin ?? null,
    revenue_growth_yoy: item.revenue_growth_yoy ?? null,
    eps_growth_yoy: item.eps_growth_yoy ?? null,
    current_ratio: item.current_ratio ?? null,
    debt_equity_ratio: item.debt_equity_ratio ?? null,
    updated_at: null,
    day_change: item.dayGain,
    day_change_percent: item.dayGainPercent,
    accent_color: item.accentColor,
    logo_url: item.logo_url,
    market_rank: item.market_rank ?? null,
    total_supply: item.total_supply ?? null,
    max_supply: item.max_supply ?? null,
    circulating_supply: item.circulating_supply ?? null,
    fully_diluted_valuation: item.fully_diluted_valuation ?? null,
    fdv: item.fdv ?? null,
    genesis_date: item.genesis_date ?? null,
    launch_date: item.launch_date ?? null,
    sector: item.sector ?? null,
    industry: item.industry ?? null,
    country: item.country ?? null,
    ipo_date: item.ipo_date ?? null,
    performance_1w: item.performance_1w ?? null,
    performance_1m: item.performance_1m ?? null,
    performance_3m: item.performance_3m ?? null,
    performance_6m: item.performance_6m ?? null,
    performance_ytd: item.performance_ytd ?? null,
    performance_1y: item.performance_1y ?? null,
  };
  return details;
}

export async function getWatchlist(): Promise<WatchlistItem[]> {
  const watchlistId = await getCanonicalWatchlistId();
  const results = await apiGetWatchlistItems(watchlistId)
    .then((r) => {
      return r;
    })
    .catch(err => {
      console.error("get_watchlist", err);
      throw err;
    });
  const watchlist = results.map(adaptWatchlistItem);
  return watchlist;
}

function adaptWatchlistItem(item: {
  id: number;
  asset_id: number;
  symbol: string;
  name: string;
  asset_type: string;
  provider: string;
  provider_id: string;
  added_at: string;
  exchange?: string | null;
  currency?: string | null;
  logo_url?: string | null;
}): WatchlistItem {
  return {
    id: String(item.id),
    assetId: item.asset_id,
    ticker: item.symbol,
    fullName: item.name,
    name: item.name,
    assetType: item.asset_type as WatchlistItem["assetType"],
    currentPrice: null,
    dayGain: null,
    dayGainPercent: null,
    marketCap: null,
    volume: null,
    ath: null,
    atl: null,
    week_52_high: null,
    week_52_low: null,
    beta: null,
    peRatio: null,
    eps: null,
    fdv: null,
    fully_diluted_valuation: null,
    circulating_supply: null,
    total_supply: null,
    max_supply: null,
    market_rank: null,
    genesis_date: null,
    launch_date: null,
    sector: null,
    industry: null,
    country: null,
    ipo_date: null,
    shares_outstanding: null,
    performance_1w: null,
    performance_1m: null,
    performance_3m: null,
    performance_6m: null,
    performance_ytd: null,
    performance_1y: null,
     accentColor: getAccentColor(item.symbol),
     currency: (item.currency as any) ?? null,
     price_currency: (item.currency as any) ?? null,
     unit: "Standard",
     logo_url: item.logo_url ?? null,
     exchange: item.exchange ?? "",
    provider: item.provider,
    provider_id: item.provider_id,
    providerId: item.provider_id,
  };
}

export async function addToWatchlist(asset: {
  id?: number | null;
  ticker: string;
  name: string;
  assetType: string;
  exchange: string;
  provider?: string;
  providerId?: string;
}): Promise<void> {
  let assetId = asset.id;

  if (assetId == null) {
    assetId = await resolveAsset(
      asset.ticker,
      asset.provider || "",
      asset.providerId || "",
      asset.assetType,
      asset.name,
    );
  }

  if (!assetId) {
    throw new Error("Missing asset id");
  }

  const watchlistId = await getCanonicalWatchlistId();
  await apiAddWatchlistAsset(watchlistId, assetId)
    .then(() => {
    })
    .catch(err => {
      console.error("add_watchlist_asset", err);
      throw err;
    });
  try {
    await recordActivity("watchlist_added", "watchlist_item", String(assetId), { ticker: asset.ticker });
  } catch {
    // Activity logging is non-critical.
  }
  window.dispatchEvent(new CustomEvent("activity-recorded"));
}

export async function removeFromWatchlist(assetId: number | null, ticker?: string): Promise<void> {
  if (assetId == null || !Number.isFinite(assetId) || assetId <= 0) {
    throw new Error(`Cannot remove watchlist item: asset ID must be numeric, got "${assetId}"`);
  }

  const watchlistId = await getCanonicalWatchlistId();
  await apiRemoveWatchlistAsset(watchlistId, assetId)
    .then(() => {
    })
    .catch(err => {
      console.error("remove_watchlist_asset", err);
      throw err;
    });
  try {
    await recordActivity("watchlist_removed", "watchlist_item", String(assetId), { ticker: ticker ?? String(assetId) });
  } catch {
    // Activity logging is non-critical.
  }
  window.dispatchEvent(new CustomEvent("activity-recorded"));
}

const RECONCILE_MAX_CYCLES = 3;
const RECONCILE_CONCURRENCY = 3;

export function getMissingFields(item: WatchlistItem): string[] {
  const missing: string[] = [];
  if (item.currentPrice == null) missing.push("quote");
  if (!item.fullName && !item.name) missing.push("metadata");
  if (!item.logo_url) missing.push("logo");
  if (!item.currency || item.currency === "Unknown") missing.push("currency");
  return missing;
}

function isHistoryMissing(item: WatchlistItem, range: string): boolean {
  const provider = item.provider || item.provider_id || "";
  const providerId = item.providerId || item.provider_id || "";
  const assetType = item.assetType || "";
  const historyKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
  return !CHART_CACHE.has(historyKey);
}

function isTrendHistoryMissing(item: WatchlistItem): boolean {
  const provider = item.provider || item.provider_id || "";
  const providerId = item.providerId || item.provider_id || "";
  const assetType = item.assetType || "";
  const trendHistoryKey = `${item.ticker}:${provider}:${providerId}:${assetType}:1M`;
  return !CHART_CACHE.has(trendHistoryKey);
}

async function runReconcile(
  items: WatchlistItem[],
  onUpdate: (updated: WatchlistItem[]) => void,
  signal?: AbortSignal,
  baseDelayMs: number = 2000,
  generation?: number,
  getCurrentGeneration?: () => number,
): Promise<void> {
  try {
    const isCurrent = () =>
      generation === undefined ||
      !getCurrentGeneration ||
      getCurrentGeneration() === generation;

    if (!isCurrent()) return;

    let current = items.map(item => ({ ...item }));
    for (let cycle = 0; cycle < RECONCILE_MAX_CYCLES; cycle++) {
    if (signal?.aborted) return;

    const incomplete = current.filter(item => {
      const range = getInitialRange(item.assetType);
      return getMissingFields(item).length > 0 || isHistoryMissing(item, range);
    });

    if (incomplete.length === 0) {
      console.log(`[WATCHLIST_RECONCILE] cycle=${cycle + 1} complete`);
      break;
    }

    console.log(`[WATCHLIST_RECONCILE] cycle=${cycle + 1} incomplete=${incomplete.length}`);

    for (let i = 0; i < incomplete.length; i += RECONCILE_CONCURRENCY) {
      if (signal?.aborted) return;

      const batch = incomplete.slice(i, i + RECONCILE_CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map(async (item) => {
          const range = getInitialRange(item.assetType);
          const provider = item.provider || item.provider_id || "";
          const providerId = item.providerId || item.provider_id || "";
          const assetType = item.assetType || "";
          const cacheKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
          const cached = getCachedAssetDetails(cacheKey);

          if (cached) {
            const enriched = enrichWatchlistItem(item, cached);
            const enrichedMissing = getMissingFields(enriched);
            if (enrichedMissing.length === 0) {
              const points = candlesToChartPoints(cached.candles);
              const historyKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
              if (points.length > 0) {
                CHART_CACHE.set(historyKey, points);
                bumpChartRevision();
              }
              return { item, enriched };
            }
            console.log(`[WATCHLIST_RECONCILE] cache hit but still missing: ${enrichedMissing.join(", ")} for ${item.ticker}`);
          }

          const missing = getMissingFields(item);
          const historyMissing = isHistoryMissing(item, range);

          if (missing.length > 0) {
            const details = await getAssetDetails(
              item.ticker,
              item.assetId,
              range,
              item.provider || "",
              item.providerId || item.provider_id || "",
               item.assetType,
               undefined,
               false,
             );

            if (details && !signal?.aborted) {
              const enriched = enrichWatchlistItem(item, details);
              const points = candlesToChartPoints(details.candles);
              const historyKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
              if (points.length > 0) {
                CHART_CACHE.set(historyKey, points);
                bumpChartRevision();
              }
              return { item, enriched };
            }
          }

          if (historyMissing) {
            const points = await getAssetHistory(item, range);
            if (points.length > 0 && !signal?.aborted) {
              const historyKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
              CHART_CACHE.set(historyKey, points);
              bumpChartRevision();
            }
          }

          return { item, enriched: null };
        })
      );

       let changed = false;
       if (!isCurrent()) return;
      const next = current.map(ci => {
        for (const result of results) {
          if (result.status === "fulfilled") {
            const { item, enriched } = result.value;
            if (item.id === ci.id && enriched) {
              changed = true;
              return enriched;
            }
          }
        }
        return ci;
      });

      if (changed) {
        if (!isCurrent()) return;
        current = next;
        onUpdate([...current]);
      }
    }

    if (cycle < RECONCILE_MAX_CYCLES - 1 && incomplete.length > 0) {
      await new Promise(resolve => setTimeout(resolve, baseDelayMs * (cycle + 1)));
    }
  }

  if (!signal?.aborted) {
    for (let cycle = 0; cycle < RECONCILE_MAX_CYCLES; cycle++) {
      const trendIncomplete = current.filter(item => isTrendHistoryMissing(item));

      if (trendIncomplete.length === 0) {
        break;
      }

      console.log(`[WATCHLIST_TREND] cycle=${cycle + 1} incomplete=${trendIncomplete.length}`);

      for (let i = 0; i < trendIncomplete.length; i += RECONCILE_CONCURRENCY) {
        if (signal?.aborted) return;

        const batch = trendIncomplete.slice(i, i + RECONCILE_CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map(async (item) => {
            const provider = item.provider || item.provider_id || "";
            const providerId = item.providerId || item.provider_id || "";
            const assetType = item.assetType || "";
            const trendPoints = await getAssetHistory(item, "1M");

            if (trendPoints.length > 0 && !signal?.aborted) {
              const trendHistoryKey = `${item.ticker}:${provider}:${providerId}:${assetType}:1M`;
              CHART_CACHE.set(trendHistoryKey, trendPoints);
              const trend = calculateTrend(trendPoints);
              if (trend.isAvailable) {
                return { item, trend };
              }
            }
            return { item, trend: null };
          })
        );

         let trendChanged = false;
         if (!isCurrent()) return;
        const next = current.map(ci => {
          for (const result of results) {
            if (result.status === "fulfilled") {
              const { item, trend } = result.value;
              if (item.id === ci.id && trend) {
                trendChanged = true;
                return {
                  ...ci,
                  trend: trend.status,
                  trendConfidence: Math.round(trend.confidence),
                };
              }
            }
          }
          return ci;
        });

        if (trendChanged) {
          if (!isCurrent()) return;
          current = next;
          onUpdate([...current]);
        }
      }

      if (cycle < RECONCILE_MAX_CYCLES - 1 && current.some(item => isTrendHistoryMissing(item))) {
        await new Promise(resolve => setTimeout(resolve, baseDelayMs * (cycle + 1)));
      }
    }
  }
} catch (err) {
  console.error("[WATCHLIST_RECONCILE] failed:", err);
  } finally {
  }
}


let reconcileQueue: Promise<void> = Promise.resolve();

export async function reconcileWatchlist(
  items: WatchlistItem[],
  onUpdate: (updated: WatchlistItem[]) => void,
  signal?: AbortSignal,
  baseDelayMs: number = 2000,
  generation?: number,
  getCurrentGeneration?: () => number,
): Promise<void> {
  const run = async () => {
    await runReconcile(items, onUpdate, signal, baseDelayMs, generation, getCurrentGeneration);
  };
  const task = reconcileQueue.then(run, run);
  reconcileQueue = task.catch(() => {});
  return task;
}
