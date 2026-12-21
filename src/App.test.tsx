import { describe, it, expect, vi } from "vitest";
import { forwardRef } from "react";
import type { SearchableAsset } from "@/types";
import type { SuggestedAsset } from "@/components/DashboardEmptyState";
import { selectCanonicalAsset, ASSET_TYPE_PRIORITY } from "@/lib/assetSelection";

vi.mock("@/lib/assetService", () => ({
  getAssetDetails: vi.fn(),
  searchAssets: vi.fn(),
  clearPendingRequests: vi.fn(),
  getTimeRanges: vi.fn(),
  getInitialRange: vi.fn(),
  candlesToChartPoints: vi.fn(),
  handleMarketDataError: vi.fn(),
  setAssetDetailsCache: vi.fn(),
  CHART_CACHE: new Map(),
  bumpChartRevision: vi.fn(),
}));

vi.mock("@/lib/utils", () => ({
  getAssetIdentityKey: vi.fn(),
}));

vi.mock("@/api/assets", () => ({
  fetchAssetLookup: vi.fn(),
  fetchProviderStatus: vi.fn(),
}));

vi.mock("@/lib/watchlistService", () => ({
  getWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  enrichWatchlistItem: vi.fn(),
  reconcileWatchlist: vi.fn(),
}));

vi.mock("@/lib/transactionService", () => ({
  getTransactions: vi.fn(),
  dbTransactionToRecord: vi.fn(),
  addTransaction: vi.fn(),
  updateTransaction: vi.fn(),
  removeTransactions: vi.fn(),
}));

vi.mock("@/lib/transactionUtils", () => ({
  toTransactionFormData: vi.fn(),
}));

vi.mock("@/lib/positionService", () => ({
  getDashboardMetrics: vi.fn(),
  getPosition: vi.fn(),
  getPositions: vi.fn(),
  getRecentActivity: vi.fn(),
  adaptDashboardResponse: vi.fn(),
  getCanonicalPortfolioId: vi.fn(),
  refreshPortfolio: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
    useAuth: () => ({ state: "unlocked", checkStatus: vi.fn(), unlock: vi.fn(), create: vi.fn(), error: null }),
}));

vi.mock("@/context/ProfileContext", () => ({
  useProfile: () => ({ profile: null, refreshProfile: vi.fn() }),
}));

vi.mock("@/context/AssetLoadingLockContext", () => ({
  useAssetLoadingLock: () => ({
    assetLoading: false,
    loadingAssetKey: null,
    acquireAssetLock: vi.fn(() => true),
    releaseAssetLock: vi.fn(),
  }),
}));

vi.mock("@/hooks/useLoginWithConnectivity", () => ({
  useLoginWithConnectivity: () => ({
    connectivity: {
      showModal: false,
      isChecking: false,
      ensureOnline: vi.fn().mockResolvedValue(true),
      closeModal: vi.fn(),
      retry: vi.fn(),
    },
        handlers: {
            onUnlock: vi.fn(),
            onCreate: vi.fn(),
            onRestore: vi.fn(),
        },
  }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => false,
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  exit: vi.fn(),
}));

vi.mock("@/api/portfolios", () => ({
  refreshPortfolio: vi.fn(),
}));

vi.mock("@/components/TransactionModal", () => ({
  TransactionModal: () => null,
}));

vi.mock("@/components/WatchlistPage", () => ({
  Watchlist: () => null,
}));

vi.mock("@/components/AllocationPage", () => ({
  AllocationPage: () => null,
}));

vi.mock("@/components/InfoModal", () => ({
  InfoModal: () => null,
}));

vi.mock("@/components/TransactionsPage", () => ({
  TransactionsPage: () => null,
}));

vi.mock("@/components/SettingsPage", () => ({
  SettingsPage: () => null,
}));

vi.mock("@/components/TitleBar", () => ({
  TitleBar: () => null,
}));

vi.mock("@/components/shared/FloatingNavigation", () => ({
  FloatingNavigation: () => null,
}));

vi.mock("@/components/DashboardPage", () => ({
  DashboardPage: () => null,
}));

vi.mock("@/components/SearchPage", () => ({
  SearchPage: () => null,
}));

vi.mock("@/components/SearchAssetsModal", () => ({
  SearchAssetsModal: () => null,
}));

vi.mock("@/components/AssetDetailPage", () => ({
  AssetDetailPage: forwardRef(() => null),
}));

vi.mock("@/components/PerformancePage", () => ({
  PerformancePage: () => null,
}));

vi.mock("@/components/Sparkline", () => ({
  clearHistoryCache: vi.fn(),
}));

vi.mock("@/components/GraphComparisonPage", () => ({
  __esModule: true,
  default: () => null,
}));

vi.mock("@/components/auth/LockScreen", () => ({
  LockScreen: () => null,
}));

vi.mock("@/components/InternetConnectionModal", () => ({
  InternetConnectionModal: () => null,
}));

vi.mock("@/hooks/useInternetConnectivity", () => ({
  useInternetConnectivity: () => ({
    showModal: false,
    isChecking: false,
    ensureOnline: vi.fn().mockResolvedValue(true),
    closeModal: vi.fn(),
    retry: vi.fn().mockResolvedValue(true),
  }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => false,
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  exit: vi.fn(),
}));

vi.mock("lucide-react", () => ({
  AlertCircle: () => null,
  Check: () => null,
}));

const STOCK_AAPL: SearchableAsset = {
  ticker: "AAPL",
  name: "Apple Inc.",
  type: "Stock",
  exchange: "NASDAQ",
  price: 228.4,
  change24h: 1.5,
  provider: "Finnhub",
  providerId: "AAPL",
};

const CRYPTO_AAPL: SearchableAsset = {
  ticker: "AAPL",
  name: "Apple Token",
  type: "Crypto",
  exchange: "CCCAGG",
  price: 0.3,
  change24h: -2.1,
  provider: "CoinGecko",
  providerId: "aapl-token",
};

const STOCK_BTC: SearchableAsset = {
  ticker: "BTC",
  name: "BTC",
  type: "Stock",
  exchange: "",
  price: 100,
  change24h: 0,
  provider: "Finnhub",
  providerId: "BTC",
};

const CRYPTO_BTC: SearchableAsset = {
  ticker: "BTC",
  name: "Bitcoin",
  type: "Crypto",
  exchange: "CRYPTO",
  price: 65000,
  change24h: 2.5,
  provider: "CoinGecko",
  providerId: "bitcoin",
};

const ETF_GLD: SearchableAsset = {
  ticker: "GLD",
  name: "SPDR Gold Shares",
  type: "ETF",
  exchange: "ARCA",
  price: 240,
  change24h: 0.8,
  provider: "Finnhub",
  providerId: "GLD",
};

const COMMODITY_XAU: SearchableAsset = {
  ticker: "XAU",
  name: "Gold",
  type: "Commodity",
  exchange: "",
  price: 2300,
  change24h: 0.3,
  provider: "TwelveData",
  providerId: "XAU",
};

const CRYPTO_AGLD: SearchableAsset = {
  ticker: "AGLD",
  name: "Aavegotchi",
  type: "Crypto",
  exchange: "CCCAGG",
  price: 0.8,
  change24h: 1.2,
  provider: "CoinGecko",
  providerId: "aavegotchi",
};

describe("selectCanonicalAsset", () => {
  describe("ASSET_TYPE_PRIORITY", () => {
    it("ranks Stock highest, then ETF, Commodity, Crypto, Other", () => {
      expect(ASSET_TYPE_PRIORITY.Stock).toBe(5);
      expect(ASSET_TYPE_PRIORITY.ETF).toBe(4);
      expect(ASSET_TYPE_PRIORITY.Commodity).toBe(3);
      expect(ASSET_TYPE_PRIORITY.Crypto).toBe(1);
      expect(ASSET_TYPE_PRIORITY.Other).toBe(0);
    });
  });

  describe("AAPL resolution (Stock wins over Crypto)", () => {
    const SUGGESTED_AAPL: SuggestedAsset = {
      ticker: "AAPL",
      name: "Apple Inc.",
      type: "Stock",
    };

    it("selects Stock over Crypto even when Crypto is first in results (backend +10000 bug)", () => {
      const results = [CRYPTO_AAPL, STOCK_AAPL];
      const result = selectCanonicalAsset(results, SUGGESTED_AAPL);
      expect(result).toBeDefined();
      expect(result!.type).toBe("Stock");
      expect(result!.provider).toBe("Finnhub");
      expect(result!.providerId).toBe("AAPL");
    });

    it("selects the same-type match regardless of order", () => {
      const results = [STOCK_AAPL, CRYPTO_AAPL];
      const result = selectCanonicalAsset(results, SUGGESTED_AAPL);
      expect(result!.type).toBe("Stock");
    });

    it("falls back to priority ranking when type does not match any result", () => {
      const suggested: SuggestedAsset = {
        ticker: "AAPL",
        name: "Apple Inc.",
        type: "ETF",
      };
      const results = [CRYPTO_AAPL, STOCK_AAPL];
      const result = selectCanonicalAsset(results, suggested);
      expect(result!.type).toBe("Stock");
    });

    it("returns the only result when only one is available", () => {
      const result = selectCanonicalAsset([CRYPTO_AAPL], SUGGESTED_AAPL);
      expect(result).toBe(CRYPTO_AAPL);
    });
  });

  describe("BTC resolution (Crypto wins, no Stock variant)", () => {
    const SUGGESTED_BTC: SuggestedAsset = {
      ticker: "BTC",
      name: "Bitcoin",
      type: "Crypto",
    };

    it("selects Crypto when no Stock result exists", () => {
      const results = [CRYPTO_BTC];
      const result = selectCanonicalAsset(results, SUGGESTED_BTC);
      expect(result).toBeDefined();
      expect(result!.type).toBe("Crypto");
      expect(result!.provider).toBe("CoinGecko");
      expect(result!.providerId).toBe("bitcoin");
    });

    it("prefers Crypto over Stock for BTC ticker (BTC is a crypto symbol)", () => {
      const results = [STOCK_BTC, CRYPTO_BTC];
      const result = selectCanonicalAsset(results, SUGGESTED_BTC);
      expect(result!.type).toBe("Crypto");
    });
  });

  describe("GLD resolution (ETF wins)", () => {
    const SUGGESTED_GLD: SuggestedAsset = {
      ticker: "GLD",
      name: "SPDR Gold Shares",
      type: "ETF",
    };

    it("selects ETF when available", () => {
      const results = [ETF_GLD];
      const result = selectCanonicalAsset(results, SUGGESTED_GLD);
      expect(result!.type).toBe("ETF");
      expect(result!.name).toBe("SPDR Gold Shares");
    });

    it("prefers ETF over Crypto for GLD ticker", () => {
      const results = [CRYPTO_BTC, ETF_GLD];
      const result = selectCanonicalAsset(results, SUGGESTED_GLD);
      expect(result!.type).toBe("ETF");
    });
  });

  describe("Commodity resolution (XAU)", () => {
    const SUGGESTED_XAU: SuggestedAsset = {
      ticker: "XAU",
      name: "Gold",
      type: "Commodity",
    };

    it("selects Commodity over Crypto for XAU ticker", () => {
      const results = [CRYPTO_BTC, COMMODITY_XAU];
      const result = selectCanonicalAsset(results, SUGGESTED_XAU);
      expect(result!.type).toBe("Commodity");
      expect(result!.name).toBe("Gold");
    });
  });

  describe("edge cases", () => {
    it("returns undefined when results is empty", () => {
      const result = selectCanonicalAsset([], { ticker: "AAPL", name: "Apple Inc.", type: "Stock" });
      expect(result).toBeUndefined();
    });

    it("filters to same-ticker results first, ignoring unrelated tickers", () => {
      const results = [
        STOCK_AAPL,
        CRYPTO_BTC,
      ];
      const result = selectCanonicalAsset(results, { ticker: "AAPL", name: "Apple Inc.", type: "Stock" });
      expect(result!.ticker).toBe("AAPL");
      expect(result!.type).toBe("Stock");
    });

    it("returns undefined when no exact ticker match exists (no fallback to unrelated tickers)", () => {
      const results: SearchableAsset[] = [
        { ticker: "AAPLX", name: "AAPL Extended", type: "Stock" as const, exchange: "", price: 0, change24h: 0, provider: "Finnhub", providerId: "AAPLX" },
        { ticker: "AAPLY", name: "AAPL Yield", type: "ETF" as const, exchange: "", price: 0, change24h: 0, provider: "Finnhub", providerId: "AAPLY" },
      ];
      const result = selectCanonicalAsset(results, { ticker: "AAPL", name: "Apple Inc.", type: "Stock" });
      expect(result).toBeUndefined();
    });

    it("prevents AGLD (substring match) from being selected for a GLD suggested asset", () => {
      const suggested: SuggestedAsset = { ticker: "GLD", name: "SPDR Gold Shares", type: "ETF" };
      const results = [CRYPTO_AGLD];
      const result = selectCanonicalAsset(results, suggested);
      expect(result).toBeUndefined();
    });

    it("selects ETF GLD over AGLD when both are returned", () => {
      const suggested: SuggestedAsset = { ticker: "GLD", name: "SPDR Gold Shares", type: "ETF" };
      const results = [CRYPTO_AGLD, ETF_GLD];
      const result = selectCanonicalAsset(results, suggested);
      expect(result).toBeDefined();
      expect(result!.ticker).toBe("GLD");
      expect(result!.type).toBe("ETF");
    });
  });
});
