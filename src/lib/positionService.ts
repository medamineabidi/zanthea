import type { Position, PortfolioHistoryResponse, PortfolioReturnResponse, ChartTimeRange } from "@/types";
import type { CurrencyCode, MoneyUnit } from "@/api/assets";
import { getPositions as apiGetPositions, listPortfolios as apiListPortfolios, getDashboard as apiGetDashboard, type DashboardResponse } from "@/api/portfolios";
import { getRecentActivity as apiGetRecentActivity } from "@/api/activity";
import { api } from "@/api/client";
import { formatPercent } from "@/lib/format";

const pendingRequests = new Map<string, Promise<any>>();

let cachedCanonicalPortfolioId: number | null = null;

export async function getCanonicalPortfolioId(): Promise<number | null> {
  if (cachedCanonicalPortfolioId !== null) {
    return cachedCanonicalPortfolioId;
  }

  try {
    const portfolios = await apiListPortfolios();
    if (portfolios.length > 0) {
      cachedCanonicalPortfolioId = portfolios[0].id;
      return cachedCanonicalPortfolioId;
    }
  } catch (err) {
    console.error("[PORTFOLIO] failed to load canonical portfolio:", err);
  }

  return null;
}

export function invalidateCanonicalPortfolioId(): void {
  cachedCanonicalPortfolioId = null;
}

export async function getPositions(portfolioId: number): Promise<Position[]> {
  const key = `positions-${portfolioId}`;
  const existing = pendingRequests.get(key);
  if (existing) {
    return existing as Promise<Position[]>;
  }

  console.log("invoke get_positions", { portfolioId });
  const promise = apiGetPositions(portfolioId)
    .then((backendPositions) => {
      console.log("returned get_positions", { portfolioId });
      return backendPositions.map(adaptPosition);
    })
    .catch((e) => {
      console.error("get_positions", e);
      throw e;
    })
    .finally(() => {
      pendingRequests.delete(key);
    });

  pendingRequests.set(key, promise);
  return promise;
}

export function adaptPosition(p: {
  asset_id: number;
  symbol: string;
  name: string;
  asset_type: string;
  exchange: string;
  shares: number;
  average_cost: number | null;
  cost_basis: number | null;
  current_price: number | null;
  market_value: number | null;
  unrealized_pnl: number | null;
  allocation_percentage: number | null;
  day_change: number | null;
  day_change_percent: number | null;
  logo_url?: string | null;
  lots: number;
  source_currency: CurrencyCode | null;
  source_unit: MoneyUnit | null;
}): Position {
  return {
    asset_id: p.symbol,
    name: p.name,
    asset_type: p.asset_type,
    exchange: p.exchange,
    source_currency: p.source_currency ?? null,
    source_unit: p.source_unit ?? null,
    shares: p.shares,
    average_cost: p.average_cost ?? 0,
    cost_basis: p.cost_basis ?? 0,
    current_price: p.current_price ?? null,
    market_value: p.market_value ?? null,
    day_change: p.day_change ?? 0,
    day_change_percent: p.day_change_percent ?? 0,
     unrealized_gain: p.unrealized_pnl ?? 0,
     unrealized_gain_percent: (p.cost_basis ?? 0) > 0 ? ((p.unrealized_pnl ?? 0) / (p.cost_basis ?? 1)) * 100 : 0,
    fees: 0,
    dividends_total: 0,
    dividends_ttm: 0,
    trailing_per_share: 0,
    yield_pct: 0,
    yield_on_cost: 0,
    logo_url: p.logo_url ?? null,
    lots: p.lots,
  };
}

export async function getPosition(ticker: string, portfolioId?: number | null): Promise<Position | null> {
  console.log("invoke get_position", { ticker });
  const resolvedPortfolioId = portfolioId ?? await getCanonicalPortfolioId();
  if (!resolvedPortfolioId) {
    console.error("[POSITION] no portfolio id available");
    return null;
  }
  const positions = await getPositions(resolvedPortfolioId);
  const result = positions.find(p => p.asset_id === ticker) ?? null;
  if (result) {
    console.log("returned get_position");
  }
  return result;
}

export async function getDashboardMetrics(portfolioId?: number): Promise<{
  portfolioValue: number;
  investedPrincipal: number;
  dailyPnl: number;
  dailyPnlPercent: number | null;
  totalPnl: number;
  totalReturnPercent: number | null;
}> {
  console.log("[DASHBOARD RAW] fetch_start");

  const resolvedPortfolioId = portfolioId ?? await getCanonicalPortfolioId();
  if (!resolvedPortfolioId) {
    console.error("[DASHBOARD METRICS] no portfolio id available");
    return { portfolioValue: 0, investedPrincipal: 0, dailyPnl: 0, dailyPnlPercent: null, totalPnl: 0, totalReturnPercent: null };
  }

  try {
    const dashboard = await apiGetDashboard(resolvedPortfolioId);
    return adaptDashboardResponse(dashboard);
  } catch (err) {
    console.error("[DASHBOARD METRICS] fetch_failed:", err);
    throw err;
  }
}

export function adaptDashboardResponse(dashboard: DashboardResponse): {
    portfolioValue: number;
    investedPrincipal: number;
    dailyPnl: number;
    dailyPnlPercent: number | null;
    totalPnl: number;
    totalReturnPercent: number | null;
} {
    const portfolioValue = dashboard.portfolio_value ?? dashboard.total_value ?? 0;
    const totalPnl = dashboard.total_pnl ?? 0;
    // Total P&L % is a return-on-investment metric. The denominator is the
    // total cost basis of active positions (what was actually invested),
    // NOT net_external_capital or cash_balance. Using cash or deposits as the
    // denominator would make the percentage collapse or explode when idle cash
    // changes, since cash and deposits do not represent invested capital.
    const totalCostBasis =
        dashboard.positions?.reduce((sum, p) => sum + (p.cost_basis ?? 0), 0) ?? 0;
    const totalReturnPercent =
        totalCostBasis > 0 ? (totalPnl / totalCostBasis) * 100 : null;

    const dailyPnl = dashboard.daily_change ?? 0;
    const dailyPnlPercent = dashboard.daily_change_percent ?? null;

    return {
        portfolioValue,
        investedPrincipal: totalCostBasis,
        dailyPnl,
        dailyPnlPercent,
        totalPnl,
        totalReturnPercent,
    };
}

export function getPortfolioChartTone(value: number, investedPrincipal: number) {
  const returnPercent = investedPrincipal > 0 ? ((value - investedPrincipal) / investedPrincipal) * 100 : 0;
  const isAboveInvested = value >= investedPrincipal;
  return {
    stroke: isAboveInvested ? "#34d399" : "#fb3556",
    fill: isAboveInvested ? "#34d399" : "#fb3556",
    label: isAboveInvested ? "Above invested amount" : "Below invested amount",
    change: `${isAboveInvested ? "+" : ""}${formatPercent(returnPercent, { decimals: 2, sign: "never" })}`,
  };
}

export async function getDailyPnl(): Promise<number> {
  try {
    console.log("invoke get_daily_pnl");
    return 0;
  } catch (err) {
    console.error("Failed to fetch daily P&L:");
    console.error(JSON.stringify(err, null, 2));
    console.error(err);
    return 0;
  }
}

export interface DashboardData {
  portfolioValue: number;
  investedPrincipal: number;
  dailyPnl: number;
  /** Daily P&L as a percentage of yesterday's value, or null when undefined. */
  dailyPnlPercent: number | null;
  totalPnl: number;
  /** Total return as a percentage of invested principal, or null when undefined. */
  totalReturnPercent: number | null;
  recentActivity: Array<{ title: string; detail: string }>;
  /** Epoch ms of the last successful load, or null before first load. */
  lastUpdated: number | null;
  /** Epoch ms of the last successful manual portfolio refresh, or null before first refresh. */
  lastRefreshedAt: number | null;
  isLoading: boolean;
  error?: string | null;
}

export async function getRecentActivity(): Promise<Array<{ title: string; detail: string }>> {
  try {
    const events = await apiGetRecentActivity(20);
  return events.map(event => {
    const metadata = event.metadata ?? {};
    switch (event.event_type) {
      case "transaction_added": {
        const ticker = metadata.ticker;
        const hasTicker = typeof ticker === "string" && ticker.trim().length > 0 && ticker !== "unknown";
        return {
          title: "Transaction added",
          detail: hasTicker
              ? `${metadata.transaction_type ?? "transaction"} — ${ticker}`
              : `${metadata.transaction_type ?? "transaction"}`,
        };
      }
      case "transaction_updated": {
        const ticker = metadata.ticker;
        const hasTicker = typeof ticker === "string" && ticker.trim().length > 0 && ticker !== "unknown";
        return {
          title: "Transaction updated",
          detail: hasTicker
              ? `${metadata.transaction_type ?? "transaction"} — ${ticker}`
              : `${metadata.transaction_type ?? "transaction"}`,
        };
      }
      case "transaction_removed": {
        const ticker = metadata.ticker;
        const hasTicker = typeof ticker === "string" && ticker.trim().length > 0 && ticker !== "unknown";
        return {
          title: "Transaction removed",
          detail: hasTicker
              ? `${metadata.transaction_type ?? "transaction"} — ${ticker}`
              : `${metadata.transaction_type ?? "transaction"}`,
        };
      }
      case "watchlist_added":
        return {
          title: "Added to watchlist",
          detail: `${metadata.ticker ?? "asset"}`,
        };
      case "watchlist_removed":
        return {
          title: "Removed from watchlist",
          detail: `${metadata.ticker ?? "asset"}`,
        };
      case "avatar_updated":
        return {
          title: "Updated avatar",
          detail: "Profile picture changed",
        };
      case "avatar_removed":
        return {
          title: "Removed avatar",
          detail: "Profile picture removed",
        };
      case "profile_updated":
        return {
          title: "Profile updated",
          detail: "Username or profile changed",
        };
      case "portfolio_removed":
        return {
          title: "Portfolio deleted",
          detail: "All portfolio data has been removed",
        };
      default:
        return {
          title: event.event_type,
          detail: `${event.entity_type}${event.entity_id ? ` — ${event.entity_id}` : ""}`,
        };
    }
  });
  } catch (err) {
    console.error("get_recent_activity", err);
    return [];
  }
}

function toDateString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getChartRangeDates(range: ChartTimeRange): { start?: string; end?: string } {
  const now = new Date();
  const end = toDateString(now);

  if (range === "ALL") {
    return {};
  }

  const startDate = new Date(now.getTime());
  switch (range) {
    case "1M":
      startDate.setUTCMonth(startDate.getUTCMonth() - 1);
      break;
    case "3M":
      startDate.setUTCMonth(startDate.getUTCMonth() - 3);
      break;
    case "6M":
      startDate.setUTCMonth(startDate.getUTCMonth() - 6);
      break;
    case "1Y":
      startDate.setUTCFullYear(startDate.getUTCFullYear() - 1);
      break;
    case "2Y":
      startDate.setUTCFullYear(startDate.getUTCFullYear() - 2);
      break;
    case "5Y":
      startDate.setUTCFullYear(startDate.getUTCFullYear() - 5);
      break;
    case "YTD":
      startDate.setUTCFullYear(startDate.getUTCFullYear(), 0, 1);
      break;
    default:
      startDate.setUTCMonth(startDate.getUTCMonth() - 1);
  }

  return { start: toDateString(startDate), end };
}

export async function fetchPortfolioHistory(portfolioId: number, range: ChartTimeRange): Promise<PortfolioHistoryResponse> {
  const { start, end } = getChartRangeDates(range);
  const query = new URLSearchParams();
  if (start) query.set("start", start);
  if (end) query.set("end", end);
  const qs = query.toString();
  const path = `/api/v1/portfolios/${portfolioId}/history${qs ? `?${qs}` : ""}`;
  return api.get(path);
}

export async function fetchPortfolioReturn(portfolioId: number, range: ChartTimeRange): Promise<PortfolioReturnResponse> {
  const { start, end } = getChartRangeDates(range);
  const query = new URLSearchParams();
  if (start) query.set("start", start);
  if (end) query.set("end", end);
  const qs = query.toString();
  const path = `/api/v1/portfolios/${portfolioId}/history/return${qs ? `?${qs}` : ""}`;
  return api.get(path);
}

export function getChartRangeDatesForRange(range: ChartTimeRange): { start?: string; end?: string } {
  return getChartRangeDates(range);
}
