import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockGetAssetCatalog = vi.fn();
const mockSearchAssets = vi.fn();

vi.mock("@/api/assets", () => ({
    getAssetCatalog: (...args: unknown[]) => mockGetAssetCatalog(...args),
    searchAssets: (...args: unknown[]) => mockSearchAssets(...args),
}));

vi.mock("@/api/client", () => ({
    API_BASE_URL: "http://localhost:3000",
}));

let AssetLogo: typeof import("@/components/AssetLogo")["AssetLogo"];

beforeEach(async () => {
    vi.restoreAllMocks();
    mockGetAssetCatalog.mockReset();
    mockSearchAssets.mockReset();
    vi.resetModules();
    const mod = await import("@/components/AssetLogo");
    AssetLogo = mod.AssetLogo;
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("AssetLogo", () => {
    it("renders an img with logo_url when provided directly", () => {
        render(
            <AssetLogo
                asset={{ ticker: "AAPL", name: "Apple", asset_type: "Stock", logo_url: "https://example.com/aapl.png" }}
                size={32}
            />,
        );
        const img = screen.getByAltText("Apple");
        expect(img).toHaveAttribute("src", "https://example.com/aapl.png");
    });

    it("resolves logo from the shared catalog when logo_url is not provided", async () => {
        mockGetAssetCatalog.mockResolvedValue([
            { symbol: "BTC", name: "Bitcoin", asset_type: "Crypto", logo_url: "https://example.com/btc.png" },
        ]);

        render(<AssetLogo asset={{ ticker: "BTC", name: "Bitcoin", asset_type: "Crypto" }} size={32} />);

        await waitFor(() => {
            const img = screen.getByAltText("Bitcoin");
            expect(img).toHaveAttribute("src", "https://example.com/btc.png");
        });
        expect(mockGetAssetCatalog).toHaveBeenCalledTimes(1);
        expect(mockSearchAssets).not.toHaveBeenCalled();
    });

    it("falls back to searchAssets for Stock/ETF assets missing from catalog", async () => {
        mockGetAssetCatalog.mockResolvedValue([]);
        mockSearchAssets.mockResolvedValue([
            { symbol: "AAPL", ticker: "AAPL", name: "Apple Inc.", asset_type: "Stock", logo_url: "https://logo.dev/aapl.png" },
        ]);

        render(<AssetLogo asset={{ ticker: "AAPL", name: "Apple Inc.", asset_type: "Stock" }} size={32} />);

        await waitFor(() => {
            const img = screen.getByAltText("Apple Inc.");
            expect(img).toHaveAttribute("src", "https://logo.dev/aapl.png");
        });
        expect(mockGetAssetCatalog).toHaveBeenCalledTimes(1);
        expect(mockSearchAssets).toHaveBeenCalledTimes(1);
    });

    it("does not fetch the catalog more than once across mount/unmount cycles", async () => {
        mockGetAssetCatalog.mockResolvedValue([
            { symbol: "BTC", name: "Bitcoin", asset_type: "Crypto", logo_url: "https://example.com/btc.png" },
        ]);

        const { unmount } = render(
            <AssetLogo asset={{ ticker: "BTC", name: "Bitcoin", asset_type: "Crypto" }} size={32} />,
        );

        await waitFor(() => {
            expect(mockGetAssetCatalog).toHaveBeenCalledTimes(1);
        });

        await waitFor(() => {
            screen.getByAltText("Bitcoin");
        });

        unmount();

        render(<AssetLogo asset={{ ticker: "BTC", name: "Bitcoin", asset_type: "Crypto" }} size={32} />);

        await waitFor(() => {
            screen.getByAltText("Bitcoin");
        });

        expect(mockGetAssetCatalog).toHaveBeenCalledTimes(1);
    });

    it("does not search twice for the same ticker", async () => {
        mockGetAssetCatalog.mockResolvedValue([]);
        mockSearchAssets.mockResolvedValue([
            { symbol: "AAPL", ticker: "AAPL", name: "Apple", asset_type: "Stock", logo_url: "https://logo.dev/aapl.png" },
        ]);

        const { unmount } = render(
            <AssetLogo asset={{ ticker: "AAPL", name: "Apple", asset_type: "Stock" }} size={32} />,
        );

        await waitFor(() => {
            expect(mockSearchAssets).toHaveBeenCalledTimes(1);
        });

        await waitFor(() => {
            screen.getByAltText("Apple");
        });

        unmount();

        render(<AssetLogo asset={{ ticker: "AAPL", name: "Apple", asset_type: "Stock" }} size={32} />);

        await waitFor(() => {
            screen.getByAltText("Apple");
        });

        expect(mockSearchAssets).toHaveBeenCalledTimes(1);
    });

    it("reaches FallbackAvatar when catalog and search both fail to find logo", async () => {
        mockGetAssetCatalog.mockResolvedValue([]);
        mockSearchAssets.mockResolvedValue([]);

        render(<AssetLogo asset={{ ticker: "UNKNOWN", name: "Unknown Asset", asset_type: "Stock" }} size={32} />);

        await waitFor(() => {
            expect(screen.queryByRole("img")).toBeNull();
        });
    });

    it("resolves catalog failure without permanently poisoning cache", async () => {
        mockGetAssetCatalog.mockRejectedValueOnce(new Error("network error"));
        mockGetAssetCatalog.mockResolvedValueOnce([
            { symbol: "BTC", name: "Bitcoin", asset_type: "Crypto", logo_url: "https://example.com/btc.png" },
        ]);
        mockSearchAssets.mockResolvedValue([]);

        const { unmount } = render(
            <AssetLogo asset={{ ticker: "BTC", name: "Bitcoin", asset_type: "Crypto" }} size={32} />,
        );

        await waitFor(() => {
            expect(screen.queryByRole("img")).toBeNull();
        });

        unmount();

        render(<AssetLogo asset={{ ticker: "BTC", name: "Bitcoin", asset_type: "Crypto" }} size={32} />);

        await waitFor(() => {
            const img = screen.getByAltText("Bitcoin");
            expect(img).toHaveAttribute("src", "https://example.com/btc.png");
        });
    });

    it("does not retry search for a ticker that resolved to null", async () => {
        mockGetAssetCatalog.mockResolvedValue([]);
        mockSearchAssets.mockResolvedValue([]);

        render(<AssetLogo asset={{ ticker: "MISSING", name: "Missing", asset_type: "Stock" }} size={32} />);

        await waitFor(() => {
            expect(screen.queryByRole("img")).toBeNull();
        });

        render(<AssetLogo asset={{ ticker: "MISSING", name: "Missing", asset_type: "Stock" }} size={32} />);

        await waitFor(() => {
            expect(screen.queryByRole("img")).toBeNull();
        });

        expect(mockSearchAssets).toHaveBeenCalledTimes(1);
    });
});
