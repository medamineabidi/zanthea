import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { TransactionModal } from "@/components/TransactionModal";
import { ApiError } from "@/api/client";
import { loadAllPendingSubmissions } from "@/lib/transactionSubmissionStore";

const mockSearchAssets = vi.fn();
const mockGetAssetDetails = vi.fn();
const mockOnSubmit = vi.fn();
const mockOnNotification = vi.fn();

vi.mock("@/lib/assetService", () => ({
    searchAssets: (...args: any[]) => mockSearchAssets(...args),
    getAssetDetails: (...args: any[]) => mockGetAssetDetails(...args),
}));

vi.mock("@/lib/format", () => ({
    formatAccountingMoney: (v: number) => `$${v.toFixed(2)}`,
    formatTransactionMoney: (v: number) => `$${v.toFixed(2)}`,
    getCurrencySymbol: (c: string | null) => (c === "USD" ? "$" : "€"),
}));

vi.mock("@/lib/utils", () => ({
    formatExchangeName: (s: string) => s,
}));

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

beforeEach(() => {
    (localStorageMock as any).clear();
    vi.clearAllMocks();
    mockSearchAssets.mockResolvedValue([]);
    mockGetAssetDetails.mockResolvedValue(undefined);
    mockOnSubmit.mockResolvedValue(undefined);
    mockOnNotification.mockClear();
});

async function addOneLot() {
    await userEvent.click(screen.getByRole("button", { name: /add multiple/i }));
    const assetInput = await screen.findByPlaceholderText("Search by name or ticker...");
    await userEvent.type(assetInput, "AAPL");
    const quantityInput = document.querySelector('input[name="quantity"]') as HTMLInputElement;
    fireEvent.change(quantityInput, { target: { value: "10" } });
    const priceInput = document.querySelector('input[name="pricePerShare"]') as HTMLInputElement;
    fireEvent.change(priceInput, { target: { value: "228.40" } });
    const addButton = screen.getByRole("button", { name: /^add$/i });
    await act(async () => {
        await userEvent.click(addButton);
    });
    await new Promise((r) => setTimeout(r, 100));
}

async function clickCreate() {
    const createButtons = screen.getAllByRole("button", { name: /^create$/i });
    const createBtn = createButtons[createButtons.length - 1];
    await act(async () => {
        await userEvent.click(createBtn);
    });
    await new Promise((r) => setTimeout(r, 300));
}

describe("TransactionModal - failure classification", () => {
    it("marks definitive backend validation rejection as failed", async () => {
        mockOnSubmit.mockRejectedValueOnce(new ApiError(400, "bad params", "VALIDATION"));

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                mode="add"
                onNotification={mockOnNotification}
                portfolioId={1}
            />,
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        await addOneLot();
        await clickCreate();

        const stored = loadAllPendingSubmissions();
        expect(stored.length).toBe(1);
        expect(stored[0].lots[0].status).toBe("failed");
        expect(stored[0].lots[0].idempotencyKey).toBeTruthy();
    });

    it("marks network timeout as uncertain", async () => {
        mockOnSubmit.mockRejectedValueOnce(new ApiError(0, "Request timed out after 120000ms"));

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                mode="add"
                onNotification={mockOnNotification}
                portfolioId={2}
            />,
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        await addOneLot();
        await clickCreate();

        const stored = loadAllPendingSubmissions();
        expect(stored.length).toBe(1);
        expect(stored[0].lots[0].status).toBe("uncertain");
    });
});
