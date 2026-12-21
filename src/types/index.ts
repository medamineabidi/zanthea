/**
 * UI & Navigation Types
 */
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
  | "Unknown"
  | (string & {});

export type MoneyUnit = "Standard" | "Minor";

export type MoneyValue = {
  value: number;
  currency: CurrencyCode | null;
  unit: MoneyUnit;
};

export const timeRanges = ["1D", "1W", "1M", "3M", "6M", "1Y", "YTD"] as const;
export type TimeRange = typeof timeRanges[number];

export function getTimeRanges(assetType?: string): TimeRange[] {
  const ranges = assetType === "Crypto" ? [...timeRanges] : timeRanges.filter((r) => r !== "1D");
  console.log(`[step9-getTimeRanges] input=${assetType} returned=${JSON.stringify(ranges)}`);
  return ranges;
}

export function getInitialRange(assetType?: string): TimeRange {
  const range = assetType === "Crypto" ? "1D" : "1W";
  console.log(`[step9-getInitialRange] input=${assetType} returned=${range}`);
  return range;
}

export type AppPage = "dashboard" | "allocation" | "watchlist" | "transactions" | "performance" | "settings" | "analyst" | "search" | "graph_comparison";
export type TransactionTab = "Purchases" | "Sells" | "Dividends" | "Splits" | "Deposits" | "Withdrawals";
export type SettingsTab = "profile" | "data" | "security" | "providers";

/**
 * Watchlist & Asset Types
 */
export type WatchlistStatus = "Surging" | "Rising" | "Stabilizing" | "Dipping" | "Falling";

export interface TrendResult {
    status: WatchlistStatus;
    score: number;
    confidence: number;
    direction: number;
    momentum: number;
    consistency: number;
    slope: number;
    isAvailable: boolean;
}

export interface ChartPoint {
    date: string;
    value: number;
}

export interface WatchlistItem {
    id: string;
    assetId: number | null;
    ticker: string;
    fullName: string;
    name: string;
    assetType: "Crypto" | "Stock" | "ETF" | "Commodity";
    currentPrice: number | null;
    currency: CurrencyCode | null;
    price_currency: CurrencyCode | null;
    unit: MoneyUnit;
    dayGain: number | null;
    dayGainPercent: number | null;
    marketCap: number | null;
    volume: number | null;
    ath: number | null;
    atl: number | null;
    week_52_high: number | null;
    week_52_low: number | null;
    beta: number | null;
    peRatio: number | null;
    accentColor?: string;
    logo_url?: string | null;
    exchange?: string;
    provider?: string;
    provider_id?: string;
    providerId?: string;
    market_rank?: number | null;
    total_supply?: number | null;
    max_supply?: number | null;
    circulating_supply?: number | null;
    fully_diluted_valuation?: number | null;
    fdv?: number | null;
    genesis_date?: string | null;
    launch_date?: string | null;
    sector?: string | null;
    industry?: string | null;
    country?: string | null;
    ipo_date?: string | null;
    shares_outstanding?: number | null;
    performance_1w?: number | null;
    performance_1m?: number | null;
    performance_3m?: number | null;
    performance_6m?: number | null;
    performance_ytd?: number | null;
    performance_1y?: number | null;
    eps?: number | null;
    dividend_yield?: number | null;
    forward_pe?: number | null;
    ev_revenue?: number | null;
    ev_ebitda?: number | null;
    gross_margin?: number | null;
    operating_margin?: number | null;
    net_profit_margin?: number | null;
    revenue_growth_yoy?: number | null;
    eps_growth_yoy?: number | null;
    current_ratio?: number | null;
    debt_equity_ratio?: number | null;
    trend?: WatchlistStatus;
    trendConfidence?: number;
}



/**
 * Search & Asset Types
 */
export interface SearchableAsset {
    id?: number | null;
    ticker: string;
    name: string;
    type: "Crypto" | "Stock" | "ETF" | "Commodity" | "Other";
    exchange: string;
    price: number;
    change24h: number;
    logo_url?: string | null;
    provider?: string;
    providerId?: string;
}

export interface Asset {
    id: number | null;
    ticker: string;
    name: string;
    asset_type: "Crypto" | "Stock" | "ETF" | "Commodity" | "Other";
    exchange: string;
    currency?: CurrencyCode | null;
    unit?: MoneyUnit;
    provider?: string;
    providerId?: string;
    provider_id?: string;
    logo_url?: string | null;
}

export interface AssetRef {
    ticker: string;
    name: string;
    asset_type: string;
    logo_url?: string | null;
}

export interface Quote {
    asset_id: number | null;
    price: number | null;
    change_percent: number | null;
    market_cap: number | null;
    market_cap_currency: CurrencyCode | null;
    volume: number | null;
    currency: CurrencyCode | null;
    unit: MoneyUnit;
    volume_currency: CurrencyCode | null;
    timestamp: string;
}

export interface Candle {
    asset_id: number | null;
    timestamp: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number | null;
}

export interface AssetDetails {
    asset: Asset;
    quote?: Quote;
    candles: Candle[];
    ticker: string;
    name: string;
    asset_type: string;
    exchange: string;
    provider?: string;
    providerId?: string;
    provider_id?: string;
    currency: CurrencyCode | null;
    price_currency: CurrencyCode | null;
    unit: MoneyUnit;
    volume_currency: CurrencyCode | null;
    market_cap_currency: CurrencyCode | null;
    current_price: number | null;
    previous_close: number | null;
    market_cap: number | null;
    volume: number | null;
    ath: number | null;
    atl: number | null;
    week_52_high: number | null;
    week_52_low: number | null;
    beta: number | null;
    pe_ratio: number | null;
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
    updated_at: string | null;
    day_change: number | null;
    day_change_percent: number | null;
    accent_color?: string;
    logo_url?: string | null;
    performance_1d?: number | null;
    performance_1w?: number | null;
    performance_1m?: number | null;
    performance_3m?: number | null;
    performance_6m?: number | null;
    performance_ytd?: number | null;
    performance_1y?: number | null;
    revenue?: number | null;
    net_income?: number | null;
    free_cash_flow?: number | null;
    debt_equity?: number | null;
    roe?: number | null;
    sector?: string | null;
    industry?: string | null;
    country?: string | null;
    employees?: number | null;
    founded_year?: number | null;
    ceo?: string | null;
    market_rank?: number | null;
    circulating_supply?: number | null;
    max_supply?: number | null;
    fully_diluted_valuation?: number | null;
    category?: string | null;
    launch_date?: string | null;
    fdv?: number | null;
    market_cap_rank?: number | null;
    total_supply?: number | null;
    genesis_date?: string | null;
    ipo_date?: string | null;
    categories?: string[];
    hashing_algorithm?: string | null;
}

/**
 * Allocation & Portfolio Types
 */
export interface Metric {
    label: string;
    value: string;
    delta: string;
    note: string;
    trend: "positive" | "negative" | "neutral";
}

export interface AllocationData {
    id: string;
    ticker: string;
    fullName: string;
    assetType: "Equities" | "Crypto";
    positions: number;
    weight: number;
    costBasis: number;
    marketValue: number;
    gain: number;
    gainPercent: number;
    color: string;
    dayGain: number;
    dayGainPercent: number;
    avgCost: number;
    currentPrice: number;
    dividends: number;
    fees: number;
    trailingDividends: number;
    trailingPerShare: number;
    logo_url?: string | null;
}

/**
 * Transaction History Types
 */
export interface TransactionRecord {
    id: string;
    type: "purchase" | "sell" | "dividend" | "split" | "deposit" | "withdrawal";
    ticker?: string;
    name: string;
    purchaseDate: string;
    purchasedShares: number;
    currentShares: number;
    currentCostBasis: number;
    realizedPnl: number | null;
    pricePerShare: number;
    fees: number;
    currency: CurrencyCode | null;
    unit: MoneyUnit;
    exchangeRate: number;
    notes: string;
    addedAt: number;
    amountInCurrency: number | null;
    asset_type?: string;
    provider?: string;
    provider_id?: string;
    exchange?: string | null;
    logo_url?: string | null;
}

export interface Position {
    asset_id: string;
    name: string;
    asset_type: string;
    exchange: string;
    source_currency: CurrencyCode | null;
    source_unit: MoneyUnit | null;
    shares: number;
    average_cost: number;
    cost_basis: number;
    current_price: number | null;
    market_value: number | null;
    day_change: number;
    day_change_percent: number;
    unrealized_gain: number;
    unrealized_gain_percent: number;
    fees: number;
    dividends_total: number;
    dividends_ttm: number;
    trailing_per_share: number;
    yield_pct: number;
    yield_on_cost: number;
    logo_url?: string | null;
    lots: number;
}

/**
 * Database transaction model (mirrors Rust Transaction struct).
 *
 * WHY THIS EXISTS ALONGSIDE TransactionRecord:
 * TransactionRecord is the UI model with camelCase display fields (purchaseDate,
 * purchasedShares, pricePerShare, addedAt as number). The database uses snake_case
 * column names (transaction_date, quantity, unit_price, created_at as string).
 * TransactionRecord now supports all four transaction types.
 *
 * These two interfaces model the same entity at different layers. They must remain
 * separate until the UI is refactored to use database column names directly.
 */
export interface DbTransaction {
     id: string;
     transaction_type: string;
     asset_id: string;
     name: string;
     transaction_date: string;
     quantity: number | null;
     unit_price: number | null;
      fees: number | null;
      fees_currency?: CurrencyCode | null;
      fees_unit?: MoneyUnit | null;
      exchange_rate: number | null;
     dividend_amount: number | null;
     split_ratio: number | null;
     notes: string | null;
     created_at: string | null;
     asset_type?: string;
     provider?: string;
     provider_id?: string;
     exchange?: string | null;
     logo_url?: string | null;
     current_shares?: number | null;
     current_cost_basis?: number | null;
     realized_pnl?: number | null;
     currency?: CurrencyCode | null;
     unit?: MoneyUnit | null;
   }

export interface PortfolioHistoryPoint {
    date: string;
    total_value: number;
    total_cost_basis: number;
    total_pnl: number;
    value_change: number | null;
    value_change_percent: number | null;
    cash_balance: number;
    portfolio_value: number;
    total_portfolio_value: number;
    deposits: number;
    withdrawals: number;
    created_at: string;
}

export interface PortfolioHistoryResponse {
    portfolio_id: number;
    points: PortfolioHistoryPoint[];
}

export interface PortfolioReturnResponse {
    portfolio_id: number;
    return_pct: number | null;
    cash_flow_completeness: string;
    cash_flow_complete_from: string | null;
    cash_flow_complete_through: string | null;
    period_start: string;
    period_end: string;
    start_value: number;
    end_value: number;
    total_deposits: number;
    total_withdrawals: number;
    lifetime_pnl: number;
}

export const chartTimeRanges = ["1M", "3M", "6M", "1Y", "2Y", "5Y", "YTD", "ALL"] as const;
export type ChartTimeRange = typeof chartTimeRanges[number];
