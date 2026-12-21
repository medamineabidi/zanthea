import { api } from "@/api/client";

export type CurrencyCode =
  | "USD"
  | "EUR"
  | "GBP"
  | "NOK"
  | "JPY"
  | "CHF"
  | "CAD"
  | "AUD"
  | "SEK"
  | "DKK"
  | "CNY"
  | "KRW"
  | "INR"
  | "BRL"
  | "MXN"
  | "NZD"
  | "SGD"
  | "HKD"
  | "ZAR"
  | "TRY"
  | "RUB"
  | "PLN"
  | "CZK"
  | "HUF"
  | "NIS"
  | "THB"
  | "MYR"
  | "IDR"
  | "PHP"
  | "VND"
  | "ILS"
  | "AED"
  | "SAR"
  | "QAR"
  | "KWD"
  | "BHD"
  | "OMR"
  | "JOD"
  | "LBP"
  | "EGP"
  | "GBX"
  | "Unknown";

export type MoneyUnit = "Standard" | "Minor";

export interface AssetSearchResult {
  id: number | null;
  symbol: string;
  ticker?: string;
  name: string;
  asset_type: string;
  assetType?: string;
  exchange: string;
  currency: string | null;
  provider: string;
  provider_id: string;
  providerId?: string;
  logo_url: string | null;
}

export interface AssetSearchResponse {
  query: string;
  count: number;
  assets: AssetSearchResult[];
}

export interface AssetResponse {
  id: number | null;
  symbol: string;
  name: string;
  asset_type: string;
  exchange: string;
  currency: string | null;
  provider: string;
  provider_id: string;
  providerId?: string;
  logo_url: string | null;
}

export interface QuoteResponse {
    asset_id: number | null;
    price: number | null;
    change_percent: number | null;
    market_cap: number | null;
    market_cap_currency: CurrencyCode | null;
    volume: number | null;
    currency: CurrencyCode | null;
    unit: MoneyUnit;
    volume_currency: CurrencyCode | null;
}

export interface CandleResponse {
  asset_id: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
}

export interface AssetDetailsResponse {
  asset: AssetResponse;
  quote: QuoteResponse | null;
  candles: CandleResponse[] | null;
  ath: number | null;
  atl: number | null;
  week_52_high: number | null;
  week_52_low: number | null;
  pe_ratio: number | null;
  beta: number | null;
  ipo_date: string | null;
  sector: string | null;
  industry: string | null;
    country: string | null;
    currency: CurrencyCode | null;
    unit: MoneyUnit;
    volume_currency: CurrencyCode | null;
    fdv: number | null;
  circulating_supply: number | null;
  market_cap_rank: number | null;
  total_supply: number | null;
  max_supply: number | null;
   genesis_date: string | null;
   categories: string[];
   hashing_algorithm: string | null;
   previous_close: number | null;
    eps: number | null;
    dividend_yield: number | null;
    shares_outstanding: number | null;
    forward_pe: number | null;
    ev_revenue: number | null;
    ev_ebitda: number | null;
    gross_margin: number | null;
    operating_margin: number | null;
    net_profit_margin: number | null;
    revenue_growth_yoy: number | null;
    eps_growth_yoy: number | null;
    current_ratio: number | null;
    debt_equity_ratio: number | null;
    performance_1w: number | null;
   performance_1m: number | null;
   performance_3m: number | null;
   performance_6m: number | null;
   performance_ytd: number | null;
   performance_1y: number | null;
}

export async function searchAssets(
  query: string,
  signal?: AbortSignal,
): Promise<AssetSearchResult[]> {
  const params = new URLSearchParams();
  params.set("q", query);

  const data = await api.get<AssetSearchResponse>(
    `/api/v1/assets/search?${params.toString()}`,
    signal ? { signal } : undefined,
  );
  return data.assets;
}

export async function getAssetCatalog(): Promise<AssetResponse[]> {
  const data = await api.get<{
    version: number;
    count: number;
    assets: AssetResponse[];
  }>("/api/v1/assets/catalog");
  return data.assets;
}

export async function getAssetDetails(
  symbol: string,
  id: number | null | undefined,
  provider: string,
  providerId: string,
  assetType: string,
  range: string,
  assetName?: string,
  signal?: AbortSignal,
): Promise<AssetDetailsResponse | null> {
  console.log("[apiGetAssetDetails INPUT]", { symbol, id, provider, providerId, assetType, range, assetName });

  const params = new URLSearchParams();
  if (id !== undefined && id !== null && id > 0) {
    params.append("id", String(id));
  }
  params.set("range", range);
  params.set("provider", provider);
  params.set("provider_id", providerId);
  params.set("asset_type", assetType);
  if (assetName) {
    params.set("asset_name", assetName);
  }

  console.log("[apiGetAssetDetails URL]", `${encodeURIComponent(symbol)}/details?${params.toString()}`);

  const data = await api.get<AssetDetailsResponse | null>(
    `/api/v1/assets/${encodeURIComponent(symbol)}/details?${params.toString()}`,
    signal ? { signal } : undefined,
  );

  if (data === null) {
    console.log("[TRACE A] backend returned null");
    return null;
  }

  const candles = data.candles ?? [];
  console.log("[TRACE A] raw response candles.length=" + candles.length);
  if (candles.length > 0) {
    console.log("[TRACE A] first=" + JSON.stringify(candles[0]) + " last=" + JSON.stringify(candles[candles.length - 1]));
  }
  console.log(
    "[CANDLE BOUNDARY RAW]",
    candles[0],
    "keys=",
    Object.keys(candles[0] ?? {})
  );
  return data;
}

export interface AssetLookupResponse {
  id: number;
  symbol: string;
  name: string;
  asset_type: string;
  exchange: string | null;
  currency: string | null;
  provider: string;
  provider_id: string;
}

export async function fetchAssetLookup(
  symbol: string,
): Promise<AssetLookupResponse | null> {
  const data = await api.get<AssetLookupResponse | null>(
    `/api/v1/assets/${encodeURIComponent(symbol)}`,
  );
  return data;
}

export async function resolveAsset(
  ticker: string,
  provider: string,
  providerId: string,
  assetType: string,
  assetName?: string,
): Promise<number> {
  const data = await api.post<{ assetId: number }>(
    "/api/v1/assets/resolve",
    {
      ticker,
      provider,
      provider_id: providerId,
      asset_type: assetType,
      asset_name: assetName,
    },
  );
  return data.assetId;
}

export interface HistoryPoint {
  date: string;
  value: number;
}

function getRangeDates(range: string): { start: string; end: string } {
  const now = new Date();
  const end = now.toISOString().split("T")[0]!;

  const startDate = new Date(now);
  switch (range) {
    case "1D":
      startDate.setDate(now.getDate() - 1);
      break;
    case "1W":
      startDate.setDate(now.getDate() - 7);
      break;
    case "1M":
      startDate.setDate(now.getDate() - 30);
      break;
    case "3M":
      startDate.setDate(now.getDate() - 90);
      break;
    case "6M":
      startDate.setDate(now.getDate() - 180);
      break;
    case "1Y":
      startDate.setDate(now.getDate() - 365);
      break;
    case "YTD":
      startDate.setMonth(0, 1);
      break;
    default:
      startDate.setDate(now.getDate() - 30);
  }

  const start = startDate.toISOString().split("T")[0]!;
  return { start, end };
}

export async function getAssetHistory(
  ticker: string,
  provider: string,
  providerId: string,
  assetType: string,
  range: string,
): Promise<HistoryPoint[]> {
  const { start, end } = getRangeDates(range);

  const params = new URLSearchParams();
  params.set("ticker", ticker);
  params.set("provider", provider);
  params.set("provider_id", providerId);
  params.set("asset_type", assetType);
  params.set("start", start);
  params.set("end", end);

  const data = await api.get<{ data: [string, number][] }>(
    `/api/v1/assets/history?${params.toString()}`,
  );

  return data.data.map(([date, value]) => ({ date, value }));
}

export interface ProviderStatusItem {
  provider: string;
  status: "available" | "rate_limited";
  source: "local" | "provider" | null;
  retry_after_seconds: number | null;
}

export interface ProviderStatusResponse {
  providers: ProviderStatusItem[];
}

export async function fetchProviderStatus(): Promise<ProviderStatusResponse> {
  return api.get("/api/v1/providers/status");
}
