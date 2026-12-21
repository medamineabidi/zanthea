import { api } from "@/api/client";
import type { CurrencyCode, MoneyUnit } from "@/api/assets";

export interface PortfolioResponse {
  id: number;
  name: string;
  base_currency: string;
  created_at: string;
  updated_at: string;
}

export interface PositionResponse {
  asset_id: number;
  symbol: string;
  name: string;
  asset_type: string;
  exchange: string;
  shares: number;
  average_cost: number | null;
  cost_basis: number | null;
  current_price: number | null;
  source_market_value: number | null;
  market_value: number | null;
  unrealized_pnl: number | null;
  allocation_percentage: number | null;
  day_change: number | null;
  day_change_percent: number | null;
  logo_url?: string | null;
  lots: number;
  source_currency: CurrencyCode | null;
  source_unit: MoneyUnit | null;
}

export interface DashboardResponse {
  total_value: number | null;
  portfolio_value: number | null;
  cash_balance: number | null;
  opening_balance: number | null;
  net_external_capital: number | null;
  daily_change: number | null;
  daily_change_percent: number | null;
  total_pnl: number | null;
  positions: PositionResponse[];
}

export interface RefreshPortfolioResponse {
  refreshed: boolean;
  cooldown_remaining_secs: number;
  last_refreshed_at: string | null;
  dashboard: DashboardResponse;
}

export async function listPortfolios(): Promise<PortfolioResponse[]> {
  const data = await api.get<PortfolioResponse[]>("/api/v1/portfolios");
  return data;
}

export async function getPositions(
  portfolioId: number,
): Promise<PositionResponse[]> {
  const data = await api.get<PositionResponse[]>(
    `/api/v1/portfolios/${portfolioId}/positions`,
  );
  return data;
}

export async function getDashboard(
  portfolioId: number,
): Promise<DashboardResponse> {
  const data = await api.get<DashboardResponse>(
    `/api/v1/portfolios/${portfolioId}/dashboard`,
  );
  return data;
}

export async function refreshPortfolio(
  portfolioId: number,
): Promise<RefreshPortfolioResponse> {
  const data = await api.post<RefreshPortfolioResponse>(
    `/api/v1/portfolios/${portfolioId}/refresh`,
    {},
  );
  return data;
}

export async function deletePortfolio(portfolioId: number): Promise<void> {
  await api.delete(`/api/v1/portfolios/${portfolioId}`);
}

export async function setCashFlowCompleteness(
  portfolioId: number,
  status: "unknown" | "incomplete" | "complete",
  completeFrom: string | null,
  completeThrough: string | null
): Promise<PortfolioResponse> {
  return api.put(`/api/v1/portfolios/${portfolioId}/cash-flow-completeness`, {
    status,
    complete_from: completeFrom,
    complete_through: completeThrough,
  });
}
