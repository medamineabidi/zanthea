import { api } from "@/api/client";
import type { CurrencyCode, MoneyUnit } from "@/api/assets";

export interface TransactionResponse {
  id: number;
  portfolio_id: number;
  asset_id: number | null;
  ticker: string;
  name: string;
  provider: string;
  provider_id: string;
  asset_type: string;
  exchange: string | null;
  logo_url: string | null;
  transaction_type: "purchase" | "sell" | "dividend" | "split" | "deposit" | "withdrawal";
  shares: number;
  current_shares: number;
  current_cost_basis: number;
  realized_pnl: number | null;
  price: number;
  price_currency: CurrencyCode | null;
  price_unit: MoneyUnit | null;
  fees: number;
  fees_currency: CurrencyCode | null;
  fees_unit: MoneyUnit | null;
  exchange_rate: number;
  notes: string | null;
  executed_at: string;
  created_at: string;
}

export interface CreateTransactionRequest {
  portfolio_id: number;
  asset_id?: number | null;
  symbol?: string | null;
  ticker?: string | null;
  provider?: string | null;
  provider_id?: string | null;
  transaction_type: "purchase" | "sell" | "dividend" | "split" | "deposit" | "withdrawal";
  shares: number;
  price: number;
  fees: number;
  exchange_rate: number;
  notes?: string | null;
  executed_at: string;
  idempotency_key?: string | null;
}

export interface UpdateTransactionRequest {
  id: number;
  portfolio_id: number;
  transaction_type: "purchase" | "sell" | "dividend" | "split" | "deposit" | "withdrawal";
  asset_id: number | null;
  ticker: string | null;
  provider?: string | null;
  provider_id?: string | null;
  shares: number;
  price: number;
  fees: number;
  exchange_rate: number;
  notes?: string | null;
  executed_at: string;
}

export async function getTransactions(): Promise<TransactionResponse[]> {
  const data = await api.get<TransactionResponse[]>("/api/v1/transactions");
  return data;
}

export async function createTransaction(
  payload: CreateTransactionRequest,
): Promise<TransactionResponse> {
  console.log("[TX-DEBUG] api.createTransaction payload:", payload);
  const response = await api.post<TransactionResponse>("/api/v1/transactions", payload);
  console.log("[TX-DEBUG] api.createTransaction response:", response);
  return response;
}

export async function updateTransaction(
  payload: UpdateTransactionRequest,
): Promise<TransactionResponse> {
  console.log("[TX-DEBUG] api.updateTransaction payload:", payload);
  const response = await api.put<TransactionResponse>(`/api/v1/transactions/${payload.id}`, {
    portfolio_id: payload.portfolio_id,
    transaction_type: payload.transaction_type,
    asset_id: payload.asset_id,
    symbol: payload.ticker,
    provider: payload.provider ?? null,
    provider_id: payload.provider_id ?? null,
    shares: payload.shares,
    price: payload.price,
    fees: payload.fees,
    exchange_rate: payload.exchange_rate,
    notes: payload.notes?.trim() || null,
    executed_at: payload.executed_at,
  });
  console.log("[TX-DEBUG] api.updateTransaction response:", response);
  return response;
}

export async function deleteTransaction(id: number): Promise<void> {
   await api.delete(`/api/v1/transactions/${id}`);
}

export interface ImportError {
   row: number;
   field: string;
   message: string;
}

export interface ImportTransactionsResponse {
   imported: number;
   failed: number;
   errors: ImportError[];
}

export async function exportPortfolioTransactionsCsv(
   portfolioId: number,
): Promise<{ csv: string; filename: string | null }> {
   const response = await api.getRaw(`/api/v1/portfolios/${portfolioId}/transactions/export`);
   const contentDisposition = response.headers.get("content-disposition");
   let filename: string | null = null;
   if (contentDisposition) {
      const match = contentDisposition.match(/filename="([^"]+)"/);
      if (match) filename = match[1];
   }
   const csv = await response.text();
   return { csv, filename };
}

export async function importTransactionsCsv(
  csvText: string,
  importId?: string | null,
): Promise<ImportTransactionsResponse> {
  const body: { csv: string; import_id?: string } = { csv: csvText };
  if (importId) {
    body.import_id = importId;
  }
  const response = await api.post<ImportTransactionsResponse>("/api/v1/transactions/import", body);
  return response;
}
