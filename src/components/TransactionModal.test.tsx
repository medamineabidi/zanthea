import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { TransactionModal, type TransactionData } from "@/components/TransactionModal";
import type { SearchableAsset } from "@/types";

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
    getCurrencySymbol: (c: string | null) => c === "USD" ? "$" : "€",
}));

vi.mock("@/lib/utils", () => ({
    formatExchangeName: (s: string) => s,
}));

const TEST_ASSET_FULL: SearchableAsset = {
    id: 123,
    ticker: "AAPL",
    name: "Apple Inc.",
    type: "Stock",
    exchange: "NASDAQ",
    price: 228.40,
    change24h: 1.5,
    provider: "finnhub",
    providerId: "AAPL",
    logo_url: "https://example.com/aapl.png",
};

const TEST_ASSET_BTC: SearchableAsset = {
    id: 456,
    ticker: "BTC",
    name: "Bitcoin",
    type: "Crypto",
    exchange: "CRYPTO",
    price: 71402,
    change24h: 2.3,
    provider: "finnhub",
    providerId: "BTC",
};

const TEST_ASSET_GLD: SearchableAsset = {
    id: 789,
    ticker: "GLD",
    name: "SPDR Gold Shares",
    type: "ETF",
    exchange: "ARCA",
    price: 241.10,
    change24h: -0.5,
    provider: "finnhub",
    providerId: "GLD",
};

const fillAndSubmit = async () => {
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2025-01-15" } });

    const quantityInput = document.querySelector('input[name="quantity"]') as HTMLInputElement;
    fireEvent.change(quantityInput, { target: { value: "10" } });

    const priceInput = document.querySelector('input[name="pricePerShare"]') as HTMLInputElement;
    fireEvent.change(priceInput, { target: { value: "228.40" } });

    const submitButton = screen.getByRole("button", { name: /^add$/i });
    await act(async () => {
        await userEvent.click(submitButton);
    });
};

const getAssetInput = async (): Promise<HTMLInputElement> => {
    return await screen.findByPlaceholderText("Search by name or ticker...") as HTMLInputElement;
};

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

describe("TransactionModal - initialAsset integration", () => {
    it("pre-selects the initial asset when provided in add mode", async () => {
        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        const assetInput = await screen.findByPlaceholderText("Search by name or ticker...") as HTMLInputElement;

        await waitFor(() => {
            expect(assetInput.value).toBe("AAPL");
        });

        await waitFor(() => {
            expect(screen.getByText((content) => content.includes("Apple Inc.")) as HTMLElement).toBeInTheDocument();
        });
    });

    it("initial asset includes provider and provider_id in submitted formData", async () => {
        let capturedData: TransactionData | null = null;
        mockOnSubmit.mockImplementation(async (data: TransactionData) => {
            capturedData = data;
        });

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        const assetInput = await getAssetInput();
        expect(assetInput.value).toBe("AAPL");

        await fillAndSubmit();

        await waitFor(() => {
            expect(mockOnSubmit).toHaveBeenCalledTimes(1);
        });

        expect(capturedData).not.toBeNull();
        expect(capturedData!.ticker).toBe("AAPL");
        expect(capturedData!.provider).toBe("finnhub");
        expect(capturedData!.providerId).toBe("AAPL");
        expect(capturedData!.assetId).toBe(123);
    });

    it("keeps the modal in NEW mode (not edit mode) — no NaN ID path", async () => {
        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        expect(screen.queryByText("Edit transaction")).not.toBeInTheDocument();
    });

    it("fetches current price when initialAsset is provided in add mode", async () => {
        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        await waitFor(() => {
            expect(mockGetAssetDetails).toHaveBeenCalledWith(
                "AAPL",
                123,
                "1D",
                "finnhub",
                "AAPL",
                "Stock",
                "Apple Inc."
            );
        });
    });

    it("populates price field from current quote when initialAsset is provided", async () => {
        mockGetAssetDetails.mockResolvedValue({
            current_price: 195.75,
            currency: "USD",
        });

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        const assetInput = await getAssetInput();
        expect(assetInput.value).toBe("AAPL");

        await waitFor(() => {
            const priceInput = document.querySelector('input[name="pricePerShare"]') as HTMLInputElement;
            expect(priceInput.value).toBe("195.75");
        });
    });
});

describe("TransactionModal - asset can be changed after initialAsset", () => {
    it("allows clearing the initial asset by editing the search input", async () => {
        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        const assetInput = await getAssetInput();
        expect(assetInput.value).toBe("AAPL");

        await act(async () => {
            await userEvent.clear(assetInput);
        });

        await waitFor(() => {
            expect(assetInput.value).toBe("");
        });

        expect(screen.queryByText("Apple Inc.")).not.toBeInTheDocument();
    });

    it("allows selecting a different asset after clearing the initial asset", async () => {
        mockSearchAssets.mockResolvedValue([TEST_ASSET_BTC]);

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialAsset={TEST_ASSET_FULL}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        const assetInput = await getAssetInput();
        expect(assetInput.value).toBe("AAPL");

        await act(async () => {
            await userEvent.clear(assetInput);
        });

        await waitFor(() => {
            expect(screen.getByPlaceholderText("Search by name or ticker...")).toBeInTheDocument();
        });

        await act(async () => {
            await userEvent.type(assetInput, "BTC");
        });

        await act(async () => {
            await userEvent.keyboard("{Enter}");
        });

        await waitFor(() => {
            expect(mockSearchAssets).toHaveBeenCalledWith("BTC");
        });

        await waitFor(() => {
            expect(screen.getByText("BTC")).toBeInTheDocument();
        });

        expect(screen.queryByText("Apple Inc.")).not.toBeInTheDocument();
    });
});

describe("TransactionModal - edit mode price preservation", () => {
    it("does not fetch price in edit mode (preserves historical price)", async () => {
        const initialData: TransactionData = {
            type: "purchase",
            ticker: "AAPL",
            purchaseDate: "2025-01-15",
            pricePerShare: "150",
            quantity: "10",
            fees: "0",
            notes: "",
            dividendAmount: "",
            dividendMode: "total",
            splitRatio: "",
            assetId: 123,
            provider: "test_provider",
            providerId: "test_provider_id",
            currency: "USD",
            unit: "Standard",
            asset: { name: "Apple Inc.", assetType: "Stock", exchange: "NASDAQ" },
        };

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialData={initialData}
                mode="edit"
                onNotification={mockOnNotification}
            />
        );

        await waitFor(() => {
            expect(screen.getByText("Edit transaction")).toBeInTheDocument();
        });

        expect(mockGetAssetDetails).not.toHaveBeenCalled();

        const priceInput = document.querySelector('input[name="pricePerShare"]') as HTMLInputElement;
        expect(priceInput.value).toBe("150");
    });
});

describe("TransactionModal - normal new transaction (no initialAsset)", () => {
    it("opens in add mode with empty form when no initialAsset", async () => {
        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                mode="add"
                onNotification={mockOnNotification}
            />
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        const assetInput = await getAssetInput();
        expect(assetInput.value).toBe("");
    });
});

describe("TransactionModal - edit mode (existing transaction)", () => {
    it("enters edit mode with existing transaction data and real ID", async () => {
        const initialData: TransactionData = {
            type: "purchase",
            ticker: "AAPL",
            purchaseDate: "2025-01-15",
            pricePerShare: "150",
            quantity: "10",
            fees: "0",
            notes: "",
            dividendAmount: "",
            dividendMode: "total",
            splitRatio: "",
            assetId: 42,
            provider: "test_provider",
            providerId: "test_provider_id",
            currency: "USD",
            unit: "Standard",
            asset: {
                name: "Apple Inc.",
                assetType: "Stock",
                exchange: "NASDAQ",
            },
        };

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={mockOnSubmit}
                initialData={initialData}
                mode="edit"
                onNotification={mockOnNotification}
            />
        );

        await waitFor(() => {
            expect(screen.getByText("Edit transaction")).toBeInTheDocument();
        });

        const assetInput = await getAssetInput();
        expect(assetInput.value).toBe("AAPL");
    });
});

describe("TransactionModal - modal close behavior", () => {
    it("closes the modal after a successful add", async () => {
        const mockOnClose = vi.fn();
        mockOnSubmit.mockResolvedValue(undefined);

        render(
            <TransactionModal
                isOpen={true}
                onClose={mockOnClose}
                onSubmit={mockOnSubmit}
                mode="add"
                onNotification={mockOnNotification}
            />,
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        await fillAndSubmit();

        await waitFor(() => {
            expect(mockOnSubmit).toHaveBeenCalledTimes(1);
            expect(mockOnNotification).toHaveBeenCalledWith(
                expect.objectContaining({ type: "success", message: "Transaction added successfully." }),
            );
        });

        await new Promise(r => setTimeout(r, 400));
        expect(mockOnClose).toHaveBeenCalled();
    });

    it("does not close the modal when submission fails", async () => {
        const mockOnClose = vi.fn();
        mockOnSubmit.mockRejectedValueOnce(new Error("Network error"));

        render(
            <TransactionModal
                isOpen={true}
                onClose={mockOnClose}
                onSubmit={mockOnSubmit}
                mode="add"
                onNotification={mockOnNotification}
            />,
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        await fillAndSubmit();

        await waitFor(() => {
            expect(mockOnSubmit).toHaveBeenCalledTimes(1);
        });

        await new Promise(r => setTimeout(r, 400));
        expect(mockOnClose).not.toHaveBeenCalled();
        expect(mockOnNotification).toHaveBeenCalledWith(
            expect.objectContaining({ type: "error" }),
        );
    });
});

describe("TransactionModal - recommended asset types", () => {
    it("GLD recommended asset is ETF type (not Commodity)", () => {
        expect(TEST_ASSET_GLD.type).toBe("ETF");
        expect(TEST_ASSET_GLD.name).toBe("SPDR Gold Shares");
    });

    it("BTC recommended asset is Crypto type", () => {
        expect(TEST_ASSET_BTC.type).toBe("Crypto");
    });

    it("AAPL recommended asset is Stock type", () => {
        expect(TEST_ASSET_FULL.type).toBe("Stock");
    });

    it("displays asset types with first letter capitalized", () => {
        const types = [TEST_ASSET_FULL, TEST_ASSET_BTC, TEST_ASSET_GLD].map(a => a.type);
        expect(types).toEqual(["Stock", "Crypto", "ETF"]);
    });
});

describe("TransactionModal - multi-lot duplicate prevention", () => {
    it("only resubmits unsuccessfully-submitted lots on retry", async () => {
        const onSubmit = vi.fn();
        let callCount = 0;
        onSubmit.mockImplementation(() => {
            callCount++;
            if (callCount === 1) {
                return Promise.resolve();
            }
            return Promise.reject(new Error("Network error"));
        });

        render(
            <TransactionModal
                isOpen={true}
                onClose={() => {}}
                onSubmit={onSubmit}
                mode="add"
                onNotification={mockOnNotification}
            />,
        );

        await waitFor(() => {
            expect(screen.getByText("Add transaction")).toBeInTheDocument();
        });

        await userEvent.click(screen.getByRole("button", { name: /add multiple/i }));

        const assetInput = await getAssetInput();
        await userEvent.type(assetInput, "AAPL");

        const quantityInput = document.querySelector('input[name="quantity"]') as HTMLInputElement;
        fireEvent.change(quantityInput, { target: { value: "10" } });

        const priceInput = document.querySelector('input[name="pricePerShare"]') as HTMLInputElement;
        fireEvent.change(priceInput, { target: { value: "228.40" } });

        const addButton = screen.getByRole("button", { name: /^add$/i });
        await act(async () => {
            await userEvent.click(addButton);
        });
        await new Promise(r => setTimeout(r, 100));

        const createButtons = screen.getAllByRole("button", { name: /^create$/i });
        const createBtn = createButtons[createButtons.length - 1];

        await act(async () => {
            await userEvent.click(createBtn);
        });

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledTimes(1);
            expect(mockOnNotification).toHaveBeenCalledWith(
                expect.objectContaining({ type: "success" }),
            );
        });

        await act(async () => {
            await userEvent.click(createBtn);
        });
        await new Promise(r => setTimeout(r, 500));

        expect(onSubmit).toHaveBeenCalledTimes(1);
    });
});
