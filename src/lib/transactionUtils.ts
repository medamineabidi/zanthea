import { toDateInputValue } from "./dateUtils";
import type { TransactionRecord, SearchableAsset } from "@/types";
import type { TransactionData } from "@/components/TransactionModal";

export function toTransactionFormData(record: TransactionRecord): TransactionData {
  const hasProvider = !!(record.provider && record.provider.trim());
  const base: TransactionData = {
    type: record.type ?? "purchase",
    ticker: record.ticker ?? "",
    purchaseDate: toDateInputValue(record.purchaseDate),
    pricePerShare: record.pricePerShare != null ? String(record.pricePerShare) : "",
    quantity: record.purchasedShares != null ? String(record.purchasedShares) : "",
    fees: record.fees != null ? String(record.fees) : "",
    notes: record.notes ?? "",
    dividendAmount: "",
    dividendMode: "total",
    splitRatio: "",
    assetId: null,
    provider: record.provider ?? "",
    providerId: record.provider_id ?? "",
    currency: record.currency ?? null,
    unit: record.unit ?? null,
    asset: hasProvider
      ? {
          name: record.name,
          assetType: (record.asset_type as SearchableAsset["type"]) || "Other",
          exchange: record.exchange ?? "",
        }
      : undefined,
  };

  if (record.type === "dividend") {
    base.dividendAmount = record.pricePerShare != null && record.pricePerShare > 0
      ? String(record.pricePerShare)
      : "";
    base.dividendMode = "total";
  }

  if (record.type === "split") {
    base.splitRatio = record.purchasedShares != null && record.purchasedShares > 0
      ? String(record.purchasedShares)
      : "";
  }

  return base;
}

export function getTotalPrice(record: TransactionRecord): number {
  if (record.type === "deposit" || record.type === "withdrawal") {
    return record.pricePerShare;
  }
  if (record.type === "dividend") {
    return record.pricePerShare;
  }
  if (record.type === "split") {
    return 0;
  }
  return record.pricePerShare * record.purchasedShares;
}

export function createTransactionRecord(data: TransactionData, existing?: TransactionRecord, currentShares?: number): TransactionRecord {
  const ticker = data.ticker.trim().toUpperCase();

  let pricePerShare = 0;
  let quantity = 0;
  let fees = 0;

  if (data.type === "purchase" || data.type === "sell") {
    pricePerShare = Number(data.pricePerShare) || 0;
    quantity = Number(data.quantity) || 0;
    fees = data.fees ? Number(data.fees) : 0;
  }

  if (data.type === "dividend") {
    const dividendAmount = parseFloat(data.dividendAmount) || 0;
    if (data.dividendMode === "perShare" && currentShares && currentShares > 0) {
      pricePerShare = dividendAmount * currentShares;
    } else {
      pricePerShare = dividendAmount;
    }
    quantity = 0;
    fees = 0;
  }

  if (data.type === "split") {
    const ratio = parseFloat(data.splitRatio) || 0;
    pricePerShare = 0;
    quantity = ratio;
    fees = 0;
  }

  if (data.type === "deposit" || data.type === "withdrawal") {
    pricePerShare = Number(data.pricePerShare) || 0;
    quantity = 0;
    fees = 0;
  }

  let amountInCurrency: number | null = null;
  if (data.type === "dividend") {
    amountInCurrency = pricePerShare;
  } else if (data.type === "deposit" || data.type === "withdrawal") {
    amountInCurrency = pricePerShare;
  }

  return {
    id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: data.type,
    ticker,
    name: existing?.name ?? ticker,
    purchaseDate: data.purchaseDate,
    purchasedShares: quantity,
    currentShares: currentShares ?? 0,
    currentCostBasis: 0,
    realizedPnl: null,
    pricePerShare,
    fees,
     exchangeRate: 1,
     currency: data.currency ?? null,
     unit: data.unit ?? "Standard",
     amountInCurrency,
     notes: data.notes.trim(),
    addedAt: Date.now(),
  };
}