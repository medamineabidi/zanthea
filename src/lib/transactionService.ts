import type { DbTransaction, TransactionRecord } from "@/types";
import { getTransactions as apiGetTransactions, createTransaction as apiCreateTransaction, updateTransaction as apiUpdateTransaction, deleteTransaction as apiDeleteTransaction, type TransactionResponse, type UpdateTransactionRequest } from "@/api/transactions";
import { generateIdempotencyKey } from "@/api/client";

export const idempotencyKeyCache = new Map<string, string>();

const pendingRequests = new Map<string, Promise<any>>();

export async function getTransactions(): Promise<DbTransaction[]> {
  const key = "transactions";
  const existing = pendingRequests.get(key);

  if (existing) {
    return existing as Promise<DbTransaction[]>;
  }

  console.log("invoke get_transactions");
  const request = apiGetTransactions()
    .then((backendTxs) => {
      console.log("returned get_transactions");
      return backendTxs.map(adaptDbTransaction);
    })
    .catch(err => {
      console.error("get_transactions", err);
      throw err;
    })
    .finally(() => {
      pendingRequests.delete(key);
    });

  pendingRequests.set(key, request);

  return request;
}

function adaptDbTransaction(tx: TransactionResponse): DbTransaction {
  return {
    id: String(tx.id),
    transaction_type: tx.transaction_type as DbTransaction["transaction_type"],
    asset_id: tx.ticker,
    name: tx.name,
    transaction_date: tx.executed_at,
    quantity: tx.shares,
    unit_price: tx.price,
     fees: tx.fees,
     fees_currency: tx.fees_currency ?? null,
     fees_unit: tx.fees_unit ?? null,
     exchange_rate: tx.exchange_rate,
    dividend_amount: null,
    split_ratio: null,
    notes: tx.notes,
    created_at: tx.created_at,
    asset_type: tx.asset_type,
    provider: tx.provider,
    provider_id: tx.provider_id,
    exchange: tx.exchange,
    logo_url: tx.logo_url,
    current_shares: tx.current_shares,
    current_cost_basis: tx.current_cost_basis,
    realized_pnl: tx.realized_pnl,
    currency: tx.price_currency ?? null,
    unit: tx.price_unit ?? null,
  };
}

export function dbTransactionToRecord(db: DbTransaction): TransactionRecord {
  const isDividend = db.transaction_type === "dividend";
  const isSplit = db.transaction_type === "split";
  const isCash = db.transaction_type === "deposit" || db.transaction_type === "withdrawal";

  console.log("[PIPELINE-2] DbTransaction.ticker=", db.asset_id, "DbTransaction.name=", db.name);

  const pricePerShare = isDividend ? 0 : (isSplit ? 0 : (db.unit_price ?? 0));
  const fees = isDividend || isSplit ? 0 : (db.fees ?? 0);

  // amountInCurrency represents the transaction currency value:
  // - dividend: dividend cash amount (source currency)
  // - cash (deposit/withdrawal): the cash amount (USD)
  // - trades: price per share * shares (source currency) — not used directly for formatting
  //   but available for reference
  const amountInCurrency = isDividend
    ? (db.quantity ?? 0)  // dividend_amount is stored in quantity field
    : isCash
      ? pricePerShare
      : null;

  return {
    id: db.id,
    type: db.transaction_type as TransactionRecord["type"],
    ticker: db.asset_id,
    name: db.name,
    purchaseDate: db.transaction_date,
    purchasedShares: isDividend ? 0 : (db.quantity ?? 0),
    currentShares: db.current_shares ?? 0,
    currentCostBasis: db.current_cost_basis ?? 0,
    realizedPnl: db.realized_pnl ?? null,
    pricePerShare: pricePerShare,
    fees: fees,
    exchangeRate: db.exchange_rate ?? 1,
    notes: db.notes ?? "",
    currency: db.currency ?? null,
    unit: db.unit ?? "Standard",
    amountInCurrency: amountInCurrency,
    addedAt: db.created_at ? new Date(db.created_at).getTime() : Date.now(),
    asset_type: db.asset_type,
    provider: db.provider,
    provider_id: db.provider_id,
    exchange: db.exchange,
    logo_url: db.logo_url,
  };
}

export async function addTransaction(payload: {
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
}): Promise<void> {
  const { asset_id, ticker, provider, provider_id, idempotency_key, ...rest } = payload;
  const isCash = payload.transaction_type === "deposit" || payload.transaction_type === "withdrawal";
  const body = {
    ...rest,
    asset_id: isCash ? null : (asset_id ?? null),
    symbol: isCash ? null : (ticker ?? payload.symbol ?? null),
    provider: isCash ? null : (provider ?? null),
    provider_id: isCash ? null : (provider_id ?? null),
    idempotency_key: idempotency_key ?? generateIdempotencyKey(),
  };
  console.log("[TX-DEBUG] transactionService.addTransaction calling api with body:", body);
  try {
    await apiCreateTransaction(body);
    console.log("[TX-DEBUG] transactionService.addTransaction api SUCCESS");
  } catch (err) {
    console.error("[TX-DEBUG] transactionService.addTransaction api ERROR:", err);
    throw err;
  }
}

export async function updateTransaction(payload: {
  id: number;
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
}): Promise<void> {
  const { asset_id, ticker, provider, provider_id, ...rest } = payload;
  const isCash = payload.transaction_type === "deposit" || payload.transaction_type === "withdrawal";
  const body: UpdateTransactionRequest = {
    ...rest,
    id: payload.id,
    portfolio_id: payload.portfolio_id,
    asset_id: isCash ? null : (asset_id ?? null),
    ticker: isCash ? null : (ticker ?? payload.symbol ?? null),
    provider: isCash ? null : (provider ?? null),
    provider_id: isCash ? null : (provider_id ?? null),
  };
  console.log("[TX-DEBUG] transactionService.updateTransaction calling api with body:", body);
  try {
    await apiUpdateTransaction(body);
    console.log("[TX-DEBUG] transactionService.updateTransaction api SUCCESS");
  } catch (err) {
    console.error("[TX-DEBUG] transactionService.updateTransaction api ERROR:", err);
    throw err;
  }
}

export async function removeTransaction(id: string): Promise<void> {
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    throw new Error("Invalid transaction id");
  }
  await apiDeleteTransaction(numericId);
}

export async function removeTransactions(ids: string[]): Promise<void> {
  for (const id of ids) {
    await removeTransaction(id);
  }
}
