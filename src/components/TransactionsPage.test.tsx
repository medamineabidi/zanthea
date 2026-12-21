import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { TransactionsPage } from "@/components/TransactionsPage";
import type { TransactionRecord } from "@/types";

const localStorageMock = (() => {
    let store: Record<string, string> = {};
    const handler = {
        get(_target: typeof store, prop: string) {
            if (prop === "getItem") return (key: string) => store[key] ?? null;
            if (prop === "setItem") return (key: string, value: string) => { store[key] = value; };
            if (prop === "removeItem") return (key: string) => { delete store[key]; };
            if (prop === "clear") return () => { store = {}; };
            if (prop === "key") return (i: number) => Object.keys(store)[i] ?? null;
            if (prop === "length") return Object.keys(store).length;
            return undefined;
        },
    };
    return new Proxy(store, handler);
})();

Object.defineProperty(window, "localStorage", {
    value: localStorageMock,
    writable: true,
    configurable: true,
});

const mockOnNew = vi.fn();
const mockOnEdit = vi.fn();
const mockOnRemove = vi.fn();

const testRecords: TransactionRecord[] = [
    {
        id: "tx-1",
        ticker: "AAPL",
        name: "Apple Inc.",
        type: "purchase",
        purchaseDate: "2025-01-15",
        pricePerShare: 228.40,
        purchasedShares: 10,
        currentShares: 10,
        currentCostBasis: 2284.00,
        realizedPnl: null,
        fees: 0,
        amountInCurrency: 2284.00,
        currency: "USD",
        unit: "Standard",
        exchangeRate: 1,
        notes: "",
        addedAt: 1736918400,
        asset_type: "Stock",
        logo_url: null,
    },
    {
        id: "tx-2",
        ticker: "MSFT",
        name: "Microsoft",
        type: "sell",
        purchaseDate: "2025-02-01",
        pricePerShare: 420.00,
        purchasedShares: 5,
        currentShares: 0,
        currentCostBasis: 0,
        realizedPnl: 100.00,
        fees: 0,
        amountInCurrency: 2100.00,
        currency: "USD",
        unit: "Standard",
        exchangeRate: 1,
        notes: "",
        addedAt: 1738396800,
        asset_type: "Stock",
        logo_url: null,
    },
];

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
});

afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
});

function renderPage(records: TransactionRecord[] = testRecords) {
    return render(
        <TransactionsPage
            records={records}
            onNewTransaction={mockOnNew}
            onEditTransaction={mockOnEdit}
            onRemoveTransactions={mockOnRemove}
        />,
    );
}

function getRowElement(ticker: string): HTMLElement {
    const elements = screen.getAllByText(ticker);
    const row = elements[0].closest('[class*="cursor-pointer"]');
    if (!row) throw new Error(`Could not find row for ${ticker}`);
    return row as HTMLElement;
}

describe("TransactionsPage - tab persistence", () => {
    it("persists the active tab to localStorage when switched", async () => {
        renderPage();

        await waitFor(() => {
            expect(screen.getByRole("button", { name: /purchases/i })).toBeInTheDocument();
        });

        const sellsTab = screen.getByRole("button", { name: /sells/i });
        fireEvent.click(sellsTab);

        await waitFor(() => {
            expect(localStorage.getItem("zanthea.transactions.activeTab")).toBe("Sells");
        });
    });

    it("restores the persisted tab on mount if it is valid", () => {
        localStorage.setItem("zanthea.transactions.activeTab", "Dividends");

        renderPage();

        const dividendsTab = screen.getByRole("button", { name: /dividends/i });
        expect(dividendsTab).toHaveClass("bg-zinc-900/80");
    });

    it("falls back to the default tab when stored value is invalid", () => {
        localStorage.setItem("zanthea.transactions.activeTab", "InvalidTab");

        renderPage();

        const purchasesTab = screen.getByRole("button", { name: /purchases/i });
        expect(purchasesTab).toHaveClass("bg-zinc-900/80");
    });

    it("falls back to the default tab when no stored value exists", () => {
        renderPage();

        const purchasesTab = screen.getByRole("button", { name: /purchases/i });
        expect(purchasesTab).toHaveClass("bg-zinc-900/80");
    });
});

describe("TransactionsPage - row selection on tab switch", () => {
    it("clears selected row when switching tabs", async () => {
        renderPage();

        await waitFor(() => {
            expect(screen.getByRole("button", { name: /purchases/i })).toBeInTheDocument();
        });

        const row = getRowElement("AAPL");
        fireEvent.click(row);

        await waitFor(() => {
            expect(row).toHaveClass("bg-white/[0.04]");
        });

        const sellsTab = screen.getByRole("button", { name: /sells/i });
        fireEvent.click(sellsTab);

        await waitFor(() => {
            expect(localStorage.getItem("zanthea.transactions.activeTab")).toBe("Sells");
        });

        const purchasesTab = screen.getByRole("button", { name: /purchases/i });
        fireEvent.click(purchasesTab);

        await waitFor(() => {
            expect(purchasesTab).toHaveClass("bg-zinc-900/80");
        });

        const rowAfter = getRowElement("AAPL");
        expect(rowAfter).not.toHaveClass("bg-white/[0.04]");
    });

    it("switching back to a previous tab does not restore old selection", async () => {
        renderPage();

        await waitFor(() => {
            expect(screen.getByRole("button", { name: /purchases/i })).toBeInTheDocument();
        });

        let row = getRowElement("AAPL");
        fireEvent.click(row);

        await waitFor(() => {
            expect(row).toHaveClass("bg-white/[0.04]");
        });

        const sellsTab = screen.getByRole("button", { name: /sells/i });
        fireEvent.click(sellsTab);

        await waitFor(() => {
            expect(screen.getByRole("button", { name: /sells/i })).toHaveClass("bg-zinc-900/80");
        });

        const purchasesTab = screen.getByRole("button", { name: /purchases/i });
        fireEvent.click(purchasesTab);

        await waitFor(() => {
            expect(purchasesTab).toHaveClass("bg-zinc-900/80");
        });

        row = getRowElement("AAPL");
        expect(row).not.toHaveClass("bg-white/[0.04]");
    });

    it("does not persist row selection to localStorage", async () => {
        renderPage();

        await waitFor(() => {
            expect(screen.getByRole("button", { name: /purchases/i })).toBeInTheDocument();
        });

        const row = getRowElement("AAPL");
        fireEvent.click(row);

        await waitFor(() => {
            expect(row).toHaveClass("bg-white/[0.04]");
        });

        expect(localStorage.getItem("zanthea.transactions.activeTab")).toBe("Purchases");
        expect(localStorage.key(0)).toBe("zanthea.transactions.activeTab");
        expect(localStorage.length).toBe(1);
    });
});
