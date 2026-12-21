import type { TransactionTab } from "@/types";

export const transactionTabs: Array<{ label: TransactionTab; count: number }> = [
    { label: "Purchases", count: 9 },
    { label: "Sells", count: 0 },
    { label: "Dividends", count: 0 },
    { label: "Splits", count: 0 },
    { label: "Deposits", count: 0 },
    { label: "Withdrawals", count: 0 },
];
