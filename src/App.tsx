import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { exit } from "@tauri-apps/plugin-process";

import { TransactionModal, type TransactionData } from "@/components/TransactionModal";
import { Watchlist } from "@/components/WatchlistPage";
import { AllocationPage } from "@/components/AllocationPage";
import { InfoModal } from "@/components/InfoModal";
import { TransactionsPage } from "@/components/TransactionsPage";
import { SettingsPage } from "@/components/SettingsPage";
import { TitleBar } from "@/components/TitleBar";
import { FloatingNavigation } from "@/components/shared/FloatingNavigation";
import { DashboardPage } from "@/components/DashboardPage";
import type { SuggestedAsset } from "@/components/DashboardEmptyState";
import { SearchPage } from "@/components/SearchPage";
import { SearchAssetsModal } from "@/components/SearchAssetsModal";
import { AssetDetailPage, type AssetDetailPageHandle } from "@/components/AssetDetailPage";
import { PerformancePage } from "@/components/PerformancePage";
import GraphComparisonPage from "@/components/GraphComparisonPage";
import { toTransactionFormData } from "@/lib/transactionUtils";
import { isCurrentGeneration } from "@/lib/generationGuard";
import { getAssetDetails, searchAssets, getTimeRanges, getInitialRange, candlesToChartPoints, handleMarketDataError, setAssetDetailsCache, CHART_CACHE, bumpChartRevision } from "@/lib/assetService";
import { getAssetIdentityKey } from "@/lib/utils";
import { fetchAssetLookup, fetchProviderStatus, type ProviderStatusItem } from "@/api/assets";
import { getWatchlist, addToWatchlist, removeFromWatchlist, enrichWatchlistItem, reconcileWatchlist, getMissingFields } from "@/lib/watchlistService";
import { getTransactions, dbTransactionToRecord, addTransaction, updateTransaction, removeTransactions } from "@/lib/transactionService";
import type { AppPage, TimeRange, TransactionRecord, WatchlistItem, AssetDetails, SearchableAsset, ChartPoint, Position } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/context/ProfileContext";
import { useAuthInit } from "@/context/AuthInitContext";
import { normalizeError } from "@/lib/appError";
import { LockScreen } from "@/components/auth/LockScreen";
import { RestoreFlow, type RestoreFlowHandle } from "@/components/RestoreFlow";
import { NotificationToast } from "@/components/NotificationToast";
import { InternetConnectionModal } from "@/components/InternetConnectionModal";
import { useLoginWithConnectivity } from "@/hooks/useLoginWithConnectivity";
import {
  getDashboardMetrics,
  getPosition,
  getPositions,
  getRecentActivity,
  adaptDashboardResponse,
  type DashboardData,
} from "@/lib/positionService";
import { getAuthToken } from "@/lib/authToken";
import { refreshPortfolio } from "@/api/portfolios";
import { selectCanonicalAsset } from "@/lib/assetSelection";

const NOTIFICATION_DURATION_MS = 3000;

export default function App() {
  const [watchlistItems, setWatchlistItems] = useState<WatchlistItem[]>([]);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<TransactionRecord | null>(null);
  const [initialAsset, setInitialAsset] = useState<SearchableAsset | null>(null);
  const [transactionItems, setTransactionItems] = useState<TransactionRecord[]>([]);
  const [currentPage, setCurrentPage] = useState<AppPage>("dashboard");
  const [navigationKey, setNavigationKey] = useState(0);
  const [returnToPage, setReturnToPage] = useState<AppPage | null>(null);
  const [selectedTimeRange, setSelectedTimeRange] = useState<TimeRange>("1W");

  const navigateToPage = useCallback((page: AppPage) => {
    setCurrentPage(page);
    setNavigationKey((k) => k + 1);
  }, []);

  const [notification, setNotification] = useState<{
    id: number;
    type: "success" | "error" | "info" | "loading";
    message: string;
  } | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const notificationIdRef = useRef(0);
  const startupValuationRef = useRef(false);
  const notificationDisplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const notificationExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const restoreFlowRef = useRef<RestoreFlowHandle | null>(null);

    const handleRestoreFromLock = () => {
        restoreFlowRef.current?.start();
    };

  const notify = (newNotification: { type: "success" | "error" | "info" | "loading"; message: string } | null) => {
    if (notificationDisplayTimerRef.current !== null) {
      window.clearTimeout(notificationDisplayTimerRef.current);
      notificationDisplayTimerRef.current = null;
    }
    if (notificationExitTimerRef.current !== null) {
      window.clearTimeout(notificationExitTimerRef.current);
      notificationExitTimerRef.current = null;
    }

    if (!newNotification) {
      setNotification(null);
      setIsExiting(false);
      return;
    }

    const id = ++notificationIdRef.current;
    setNotification({ ...newNotification, id });
    setIsExiting(false);

    if (newNotification.type === "loading") {
      return;
    }

    notificationDisplayTimerRef.current = window.setTimeout(() => {
      setIsExiting(true);
      notificationDisplayTimerRef.current = null;

      notificationExitTimerRef.current = window.setTimeout(() => {
        setNotification(null);
        setIsExiting(false);
        notificationExitTimerRef.current = null;
      }, 180);
    }, NOTIFICATION_DURATION_MS);
  };

  const [activeAssetDetail, setActiveAssetDetail] = useState<AssetDetails | null>(null);
  const [activeAssetWatchItem, setActiveAssetWatchItem] = useState<WatchlistItem | null>(null);
  const [assetDetailHistory, setAssetDetailHistory] = useState<ChartPoint[] | null>(null);
  const [assetDetailLoading, setAssetDetailLoading] = useState(false);
  const assetRequestGenerationRef = useRef(0);
  const assetDetailPageRef = useRef<AssetDetailPageHandle>(null);

  const [dashboardData, setDashboardData] = useState<DashboardData>({
    portfolioValue: 0,
    investedPrincipal: 0,
    dailyPnl: 0,
    dailyPnlPercent: null,
    totalPnl: 0,
    totalReturnPercent: null,
    recentActivity: [],
    lastUpdated: null,
    lastRefreshedAt: null,
    isLoading: true,
    error: null,
  });

  const [positions, setPositions] = useState<Position[]>([]);
  const [positionsLoading, setPositionsLoading] = useState(false);

  const [canonicalPortfolioId, setCanonicalPortfolioId] = useState<number | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [cooldownRemainingSecs, setCooldownRemainingSecs] = useState<number | null>(null);
  const [refreshHistoryKey, setRefreshHistoryKey] = useState(0);
  const cooldownTimerRef = useRef<number | null>(null);

  const [watchlistLoading, setWatchlistLoading] = useState(false);
  const [watchlistError, setWatchlistError] = useState<string | null>(null);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);

  const initialized = useRef(false);
  const watchlistFetchIdRef = useRef(0);
  const dashboardLoadGenerationRef = useRef(0);
  const positionsFetchIdRef = useRef(0);
  const availableTimeRanges = useMemo(() => getTimeRanges(), []);

  const { initialAuthStatus } = useAuthInit();
  const auth = useAuth(initialAuthStatus);
  const { profile, refreshProfile } = useProfile();

  const { connectivity, handlers: authHandlers } = useLoginWithConnectivity({
    onUnlock: auth.unlock,
    onCreate: auth.create,
    onRestore: auth.state === "create" ? handleRestoreFromLock : undefined,
  });

  const handleCloseApplication = useCallback(async () => {
    if (await isTauri()) {
      await exit(0);
    } else {
      window.closeApp?.();
    }
  }, []);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    if (!initialAuthStatus) {
      const initializeApp = async () => {
        await auth.checkStatus();
      };
      initializeApp();
    }
  }, [auth, initialAuthStatus]);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current !== null) {
        window.clearInterval(cooldownTimerRef.current);
      }
      if (notificationDisplayTimerRef.current !== null) {
        window.clearTimeout(notificationDisplayTimerRef.current);
      }
      if (notificationExitTimerRef.current !== null) {
        window.clearTimeout(notificationExitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (currentPage !== "transactions") return;
    let cancelled = false;

    const load = async () => {
      try {
        const transactions = await getTransactions();
        if (cancelled) return;
        const records = transactions.map(dbTransactionToRecord);
        setTransactionItems(records);
      } catch (error) {
        if (!cancelled) console.error("Failed to fetch transactions:", error);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [currentPage]);

  useEffect(() => {
    const initializeApp = async () => {
      if (auth.state === "unlocked") {
        if (!profile) {
          try {
            await refreshProfile();
          } catch (err) {
            console.error("Failed to load profile:", err);
          }
        }

        try {
          const { getCanonicalPortfolioId } = await import("@/lib/positionService");
          const portfolioId = await getCanonicalPortfolioId();
          if (portfolioId !== null) {
            setCanonicalPortfolioId(portfolioId);
          }
        } catch (err) {
          console.error("Failed to load canonical portfolio:", err);
        }

        await fetchWatchlist();
      } else if (auth.state === "locked") {
        ++dashboardLoadGenerationRef.current;
        if (!profile) {
          try {
            await refreshProfile();
          } catch (err) {
            console.error("Failed to load profile:", err);
          }
        }
          setCanonicalPortfolioId(null);
          setWatchlistItems([]);
          setPositions([]);
          setPositionsLoading(false);
          setDashboardData({
            portfolioValue: 0,
            investedPrincipal: 0,
            dailyPnl: 0,
            dailyPnlPercent: null,
            totalPnl: 0,
            totalReturnPercent: null,
            recentActivity: [],
            lastUpdated: null,
            lastRefreshedAt: null,
            isLoading: false,
            error: null,
          });
          setIsRefreshing(false);
          const { invalidateCanonicalPortfolioId } = await import("@/lib/positionService");
          invalidateCanonicalPortfolioId();
          const { invalidateCanonicalWatchlistId } = await import("@/lib/watchlistService");
          invalidateCanonicalWatchlistId();
      }
    };

    initializeApp();
  }, [auth.state, profile]);

  useEffect(() => {
    const handler = () => {
      // price alerts removed in MVP stabilization
    };
    window.addEventListener('openPriceAlert', handler as EventListener);
    return () => window.removeEventListener('openPriceAlert', handler);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      // Alt+Enter → Quick Search (global, works even in editable fields)
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === "Enter") {
        e.preventDefault();
        setIsSearchModalOpen(true);
        return;
      }

      // Navigation shortcuts — skip when typing in editable elements
      const active = document.activeElement;
      const isEditable =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement ||
        (active instanceof HTMLElement && active.isContentEditable);

      if (isEditable) return;

      const isMac = navigator.platform.toUpperCase().includes("MAC");
      const isModifier = (isMac && e.metaKey) || (!isMac && e.ctrlKey);
      if (!isModifier) return;

      switch (e.key) {
        case "1":
          e.preventDefault();
          navigateToPage("dashboard");
          break;
        case "2":
          e.preventDefault();
          navigateToPage("allocation");
          break;
        case "3":
          e.preventDefault();
          navigateToPage("performance");
          break;
        case "4":
          e.preventDefault();
          navigateToPage("watchlist");
          break;
        case "5":
          e.preventDefault();
          navigateToPage("graph_comparison");
          break;
        case "6":
          e.preventDefault();
          navigateToPage("transactions");
          break;
        case "7":
          e.preventDefault();
          navigateToPage("search");
          break;
        case "s":
        case "S":
          e.preventDefault();
          navigateToPage("settings");
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigateToPage]);

  useEffect(() => {
    if (canonicalPortfolioId === null) {
      return;
    }

    if (!startupValuationRef.current) {
      startupValuationRef.current = true;
      void loadDashboardData();
      return;
    }

    loadDashboardData();
  }, [canonicalPortfolioId]);

  useEffect(() => {
    if (canonicalPortfolioId === null) {
      setPositions([]);
      return;
    }
    // Positions are loaded together with dashboard metrics to keep valuation sources consistent.
  }, [canonicalPortfolioId]);

  const fetchPositions = useCallback((portfolioId: number) => {
    const fetchId = ++positionsFetchIdRef.current;
    setPositionsLoading(true);
    getPositions(portfolioId)
      .then((data) => {
        if (!isCurrentGeneration(positionsFetchIdRef.current, fetchId)) return;
        setPositions(data);
      })
      .catch((err) => {
        console.error("[POSITIONS] fetch failed:", err);
        if (!isCurrentGeneration(positionsFetchIdRef.current, fetchId)) return;
        setPositions([]);
      })
      .finally(() => {
        if (!isCurrentGeneration(positionsFetchIdRef.current, fetchId)) return;
        setPositionsLoading(false);
      });
  }, []);

  const refreshDashboardActivity = async () => {
    if (canonicalPortfolioId === null) return;
    try {
      const activity = await getRecentActivity();
      setDashboardData((prev) => ({ ...prev, recentActivity: activity }));
    } catch (err) {
      console.error("[ACTIVITY REFRESH] failed:", err);
    }
  };

  useEffect(() => {
    const handler = () => {
      refreshDashboardActivity();
    };
    window.addEventListener("activity-recorded", handler as EventListener);
    return () => window.removeEventListener("activity-recorded", handler as EventListener);
  }, [refreshDashboardActivity]);

  const previousProviderStatusRef = useRef<Map<string, ProviderStatusItem> | null>(null);
  const rateLimitWarningsShownRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (auth.state !== "unlocked") return;

    let cancelled = false;
    let isFirstFetch = true;

    const checkProviderStatus = async () => {
      try {
        const status = await fetchProviderStatus();
        if (cancelled) return;

        const currentMap = new Map<string, ProviderStatusItem>();
        for (const p of status.providers) {
          currentMap.set(p.provider, p);
        }

        const previousMap = previousProviderStatusRef.current;

        if (!isFirstFetch && previousMap) {
          for (const [provider, current] of currentMap) {
            const previous = previousMap.get(provider);

            if (current.status === "rate_limited") {
              const wasAvailable = !previous || previous.status !== "rate_limited";

              if (wasAvailable && !rateLimitWarningsShownRef.current.has(provider)) {
                const source = current.source === "local" ? "receiving requests too quickly" : "temporarily rejected requests";
                const retryText = current.retry_after_seconds
                  ? ` Try again in ${current.retry_after_seconds} seconds.`
                  : " Please try again shortly.";

                notify({
                  type: "error",
                  message: `${provider} rate limit exceeded. ${source}.${retryText}`,
                });
                rateLimitWarningsShownRef.current.add(provider);
              }
            } else if (current.status === "available") {
              if (rateLimitWarningsShownRef.current.has(provider)) {
                rateLimitWarningsShownRef.current.delete(provider);
              }
            }
          }
        }

        previousProviderStatusRef.current = currentMap;
        isFirstFetch = false;
      } catch (err) {
        console.error("Failed to fetch provider status:", err);
      }
    };

    checkProviderStatus();
    const interval = setInterval(checkProviderStatus, 5000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [auth.state]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const isShortcut =
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n";

      if (!isShortcut) return;
      if (isTransactionModalOpen) return;

      const target = event.target as HTMLElement | null;
      if (!target) return;

      const tagName = target.tagName.toLowerCase();
      const isEditable =
        tagName === "input" ||
        tagName === "textarea" ||
        tagName === "select" ||
        target.isContentEditable;

      if (isEditable) return;

      event.preventDefault();
      openTransactionModal();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isTransactionModalOpen]);

  const loadDashboardData = async () => {
    if (canonicalPortfolioId === null) {
      return;
    }

    const loadId = ++dashboardLoadGenerationRef.current;
    setDashboardData((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const [metrics, activity, positionsData] = await Promise.all([
        getDashboardMetrics(canonicalPortfolioId),
        getRecentActivity(),
        getPositions(canonicalPortfolioId),
      ]);

      if (loadId !== dashboardLoadGenerationRef.current) return;

      setDashboardData((prev) => ({
        ...prev,
        portfolioValue: metrics.portfolioValue,
        investedPrincipal: metrics.investedPrincipal,
        dailyPnl: metrics.dailyPnl,
        dailyPnlPercent: metrics.dailyPnlPercent,
        totalPnl: metrics.totalPnl,
        totalReturnPercent: metrics.totalReturnPercent,
        recentActivity: activity,
        lastUpdated: Date.now(),
        isLoading: false,
        error: null,
      }));
      setPositions(positionsData);
    } catch (err) {
      if (loadId !== dashboardLoadGenerationRef.current) return;
      console.error("[LOAD PIPELINE FAILED]", err);
       const norm = normalizeError(err, { operation: "dashboard" });
       setDashboardData((prev) => ({ ...prev, isLoading: false, error: norm.userMessage }));
    }
  };

  const fetchTransactions = async () => {
    setTransactionsLoading(true);
    setTransactionsError(null);
    try {
      const data = await getTransactions();
      const records = data.map(dbTransactionToRecord);
      setTransactionItems(records);
    } catch (err) {
       console.error("[LOAD PIPELINE FAILED] fetchTransactions:", err);
       const norm = normalizeError(err, { operation: "transactions" });
       setTransactionsError(norm.userMessage);
    } finally {
      setTransactionsLoading(false);
    }
  };

  const refreshAfterTransactionChange = useCallback(async () => {
    window.dispatchEvent(new CustomEvent("transactions-changed"));
    await fetchTransactions();
    await loadDashboardData();
    if (canonicalPortfolioId !== null) {
      fetchPositions(canonicalPortfolioId);
    }
    setRefreshHistoryKey((k) => k + 1);
  }, [canonicalPortfolioId, fetchTransactions, loadDashboardData]);

    if (auth.state !== "unlocked") {
        return (
            <>
                                    <LockScreen
                                        state={auth.state}
                                        error={auth.error}
                                        onUnlock={authHandlers.onUnlock}
                                        onCreate={authHandlers.onCreate}
                                        onRestore={auth.state === "create" ? handleRestoreFromLock : undefined}
                                    />
                <RestoreFlow
                    ref={restoreFlowRef}
                    imperative
                    onNotification={notify}
                    onRestoreSuccess={() => {
                        // No-op: the webview reload after restore triggers
                        // normal app initialization, which calls checkStatus.
                    }}
                />
                <InternetConnectionModal
                    isOpen={connectivity.showModal}
                    onClose={handleCloseApplication}
                    onRetry={async () => {
                        await connectivity.retry();
                    }}
                    isRetrying={connectivity.isChecking}
                />
                <NotificationToast notification={notification} isExiting={isExiting} />
            </>
        );
    }

  const refreshDashboard = async () => {
    if (isRefreshing) return;

    if (cooldownRemainingSecs !== null && cooldownRemainingSecs > 0) {
      const mins = Math.ceil(cooldownRemainingSecs / 60);
      notify({ type: "info", message: `Refresh available in ${mins} min` });
      return;
    }

    setIsRefreshing(true);
    if (cooldownTimerRef.current !== null) {
      window.clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }

     try {
       // Historical chart and pending-request registries are intentionally
       // preserved during ordinary dashboard refreshes.
     } catch (err) {
       console.error("[LOAD STEP 2] cache clear FAILED:", err);
     }

    try {
      if (canonicalPortfolioId !== null) {
        const result = await refreshPortfolio(canonicalPortfolioId);
        const metrics = adaptDashboardResponse(result.dashboard);
        setDashboardData((prev) => ({
          ...prev,
          ...metrics,
          lastUpdated: Date.now(),
          lastRefreshedAt: result.last_refreshed_at ? new Date(result.last_refreshed_at).getTime() : prev.lastRefreshedAt,
          isLoading: false,
          error: null,
        }));

        if (result.refreshed) {
          notify({ type: "success", message: "Portfolio refreshed" });
          setCooldownRemainingSecs(null);
          setRefreshHistoryKey((k) => k + 1);
          if (canonicalPortfolioId !== null) {
            fetchPositions(canonicalPortfolioId);
          }
        } else {
          const remaining = result.cooldown_remaining_secs;
          setCooldownRemainingSecs(remaining);
          const mins = Math.ceil(remaining / 60);
          notify({ type: "info", message: `Refresh available in ${mins} min` });
          cooldownTimerRef.current = window.setInterval(() => {
            setCooldownRemainingSecs((prev) => {
              if (prev === null || prev <= 1) {
                if (cooldownTimerRef.current !== null) {
                  window.clearInterval(cooldownTimerRef.current);
                  cooldownTimerRef.current = null;
                }
                return null;
              }
              return prev - 1;
            });
          }, 1000);
        }
      }
     } catch (err) {
       console.error("[REFRESH] portfolio refresh failed:", err);
       const norm = normalizeError(err, { operation: "portfolio refresh" });
       notify({ type: "error", message: norm.userMessage });
       setCooldownRemainingSecs(null);
    } finally {
      setIsRefreshing(false);
    }

     try {
       const watchlistGeneration = ++watchlistFetchIdRef.current;
       const items = await getWatchlist();
       const enriched = await Promise.all(
        items.map(async (item): Promise<WatchlistItem> => {
           try {
             const range = getInitialRange(item.assetType);
             const provider = item.provider || "";
             const providerId = item.providerId || item.provider_id || "";
             const assetType = item.assetType || "";
             const historyKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
             const missing = getMissingFields(item);
             if (missing.length === 0 && CHART_CACHE.has(historyKey)) {
               return item;
             }
             const details = await getAssetDetails(item.ticker, item.assetId, range, provider, providerId, item.assetType);
            if (!details) {
              return {
                id: item.ticker,
                assetId: item.assetId,
                ticker: item.ticker,
                fullName: item.fullName,
                name: item.fullName || item.ticker,
                assetType: item.assetType,
                currentPrice: item.currentPrice,
                dayGain: item.dayGain,
                dayGainPercent: item.dayGainPercent,
                marketCap: item.marketCap,
                volume: null,
                ath: item.ath,
                atl: item.atl,
                week_52_high: item.week_52_high,
                week_52_low: item.week_52_low,
                beta: item.beta,
                peRatio: item.peRatio,
                accentColor: item.accentColor,
                logo_url: item.logo_url,
                exchange: item.exchange,
                currency: item.currency,
                price_currency: item.price_currency,
               unit: item.unit,
               trend: item.trend,
               trendConfidence: item.trendConfidence,
             };
            }
            return enrichWatchlistItem(item, details);
          } catch (err) {
            console.error("[WATCHLIST] enrichment failed for", item.ticker, err);
            return {
              id: item.ticker,
              assetId: item.assetId,
              ticker: item.ticker,
              fullName: item.fullName,
              name: item.fullName || item.ticker,
              assetType: item.assetType,
              currentPrice: item.currentPrice,
              dayGain: item.dayGain,
              dayGainPercent: item.dayGainPercent,
              marketCap: item.marketCap,
              volume: null,
              ath: item.ath,
              atl: item.atl,
              week_52_high: item.week_52_high,
              week_52_low: item.week_52_low,
              beta: item.beta,
              peRatio: item.peRatio,
              accentColor: item.accentColor,
              logo_url: item.logo_url,
              exchange: item.exchange,
              currency: item.currency,
              price_currency: item.price_currency,
              unit: item.unit,
            };
          }
        }),
      );
      if (watchlistGeneration !== watchlistFetchIdRef.current) {
        return;
      }
      setWatchlistItems(enriched);
      reconcileWatchlist(enriched, setWatchlistItems, undefined, 2000, watchlistGeneration, () => watchlistFetchIdRef.current).catch((err) => {
        console.error("[WATCHLIST RECONCILE] failed:", err);
      });

      if (canonicalPortfolioId !== null) {
        fetchPositions(canonicalPortfolioId);
      }

       if (activeAssetWatchItem) {
           const refreshed = enriched.find(w => (w.assetId && activeAssetWatchItem.assetId === w.assetId) || getAssetIdentityKey(w) === getAssetIdentityKey(activeAssetWatchItem));
           if (refreshed) {
              setActiveAssetWatchItem(refreshed);
              const range = getInitialRange(refreshed.assetType);
              const details = await getAssetDetails(refreshed.ticker, refreshed.assetId, range, refreshed.provider || "", refreshed.providerId || refreshed.provider_id || "", refreshed.assetType, refreshed.name || refreshed.ticker);
             if (details) {
                setActiveAssetDetail(details);
                setAssetDetailHistory(candlesToChartPoints(details.candles));
             }
            }
           }
    } catch (err) {
      console.error("[LOAD STEP 4] fetchWatchlist FAILED:", err);
    }
  };

  const fetchWatchlist = async (): Promise<WatchlistItem[]> => {
    const fetchId = ++watchlistFetchIdRef.current;
    setWatchlistLoading(true);
    setWatchlistError(null);
    await getAuthToken();
    try {
      const items = await getWatchlist();
      const settled = await Promise.allSettled(
         items.map(async (item): Promise<WatchlistItem> => {
           const range = getInitialRange(item.assetType);
           const provider = item.provider || "";
           const providerId = item.providerId || item.provider_id || "";
           const assetType = item.assetType || "";
           const historyKey = `${item.ticker}:${provider}:${providerId}:${assetType}:${range}`;
           const missing = getMissingFields(item);
           if (missing.length === 0 && CHART_CACHE.has(historyKey)) {
             return item;
           }
           const details = await getAssetDetails(item.ticker, item.assetId, range, provider, providerId, item.assetType);
           if (!details) {
            return {
              ...item,
              currentPrice: item.currentPrice,
              dayGain: item.dayGain,
              dayGainPercent: item.dayGainPercent,
              marketCap: item.marketCap,
              volume: null,
              ath: item.ath,
              atl: item.atl,
              week_52_high: item.week_52_high,
              week_52_low: item.week_52_low,
              beta: item.beta,
              peRatio: item.peRatio ?? null,
              accentColor: item.accentColor,
              logo_url: item.logo_url,
               exchange: item.exchange,
               trend: item.trend,
               trendConfidence: item.trendConfidence,
             };
          }
          return enrichWatchlistItem(item, details);
        }),
      );
      const enriched = settled.map((r, idx) => {
        if (r.status === "fulfilled") {
          return r.value;
        }
        console.error("[WATCHLIST ENRICH] item failed, keeping original:", r.reason);
        const original = items[idx];
        return {
          ...original,
          currentPrice: original.currentPrice,
          dayGain: original.dayGain,
          dayGainPercent: original.dayGainPercent,
          marketCap: original.marketCap,
          volume: null,
          ath: original.ath,
          atl: original.atl,
          week_52_high: original.week_52_high,
          week_52_low: original.week_52_low,
          beta: original.beta,
          peRatio: original.peRatio ?? null,
          accentColor: original.accentColor,
          logo_url: original.logo_url,
          exchange: original.exchange,
        };
      });
      if (fetchId !== watchlistFetchIdRef.current) {
        return enriched;
      }
      setWatchlistItems(enriched);
      reconcileWatchlist(enriched, setWatchlistItems, undefined, 2000, fetchId, () => watchlistFetchIdRef.current).catch((err) => {
        console.error("[WATCHLIST RECONCILE] failed:", err);
      });
      return enriched;
    } catch (err) {
       console.error("[LOAD PIPELINE FAILED] fetchWatchlist:", err);
       const norm = normalizeError(err, { operation: "watchlist" });
       setWatchlistError(norm.userMessage);
      return [];
    } finally {
      setWatchlistLoading(false);
    }
  };

  function openTransactionModal(record?: TransactionRecord, asset?: SearchableAsset) {
    setEditingTransaction(record ?? null);
    setInitialAsset(asset ?? null);
    setIsTransactionModalOpen(true);
  }

  async function handleTransactionSubmit(data: TransactionData & { assetId?: number | null; provider?: string; providerId?: string; asset?: { name: string; assetType: SearchableAsset["type"]; exchange: string } }) {
    console.log("[TX-DEBUG] handleTransactionSubmit START", data);
    if (canonicalPortfolioId === null) {
      throw new Error("Portfolio not loaded yet. Please wait for initialization.");
    }

    if (editingTransaction) {
      const ticker = data.ticker.trim().toUpperCase();

      let dividendAmount: number | null = null;
      let splitRatio: number | null = null;

      if (data.type === "dividend") {
        const amount = parseFloat(data.dividendAmount) || 0;
        if (data.dividendMode === "perShare") {
          const position = await getPosition(ticker, canonicalPortfolioId);
          const shares = position?.shares ?? 0;
          dividendAmount = amount * shares;
        } else {
          dividendAmount = amount;
        }
      }

      if (data.type === "split") {
        splitRatio = parseFloat(data.splitRatio) || 0;
      }

      const payload = {
        id: Number(editingTransaction.id),
        portfolio_id: canonicalPortfolioId,
        asset_id: data.assetId ?? null,
        symbol: ticker,
        provider: data.provider || null,
        provider_id: data.providerId || null,
        transaction_type: data.type,
        shares: (data.type === "purchase" || data.type === "sell") ? (parseFloat(data.quantity) || 0) : (data.type === "dividend" ? dividendAmount ?? 0 : (splitRatio ?? 0)),
        price: (data.type === "purchase" || data.type === "sell" || data.type === "deposit" || data.type === "withdrawal") ? (parseFloat(data.pricePerShare) || 0) : 0,
        fees: (data.type === "purchase" || data.type === "sell") ? (parseFloat(data.fees) || 0) : 0,
        exchange_rate: 1,
        notes: data.notes.trim() || null,
        executed_at: data.purchaseDate,
      };
      console.log("[TX-DEBUG] updateTransaction payload:", payload);

      try {
        await updateTransaction(payload);
        console.log("[TX-DEBUG] updateTransaction SUCCESS");
        console.log("[TX-SYNC] EDIT SUCCESS — dispatching transactions-changed");
      } catch (err) {
        console.error("[TX-DEBUG] updateTransaction ERROR:", err);
        throw err;
      }

      await refreshAfterTransactionChange();
    } else {
      const ticker = data.ticker.trim().toUpperCase();

      let dividendAmount: number | null = null;
      let splitRatio: number | null = null;

      if (data.type === "dividend") {
        const amount = parseFloat(data.dividendAmount) || 0;
        if (data.dividendMode === "perShare") {
          const position = await getPosition(ticker, canonicalPortfolioId);
          const shares = position?.shares ?? 0;
          dividendAmount = amount * shares;
        } else {
          dividendAmount = amount;
        }
      }

      if (data.type === "split") {
        splitRatio = parseFloat(data.splitRatio) || 0;
      }

      const payload = {
        portfolio_id: canonicalPortfolioId,
        asset_id: data.assetId ?? null,
        symbol: ticker,
        provider: data.provider || null,
        provider_id: data.providerId || null,
        transaction_type: data.type,
        shares: (data.type === "purchase" || data.type === "sell") ? (parseFloat(data.quantity) || 0) : (data.type === "dividend" ? dividendAmount ?? 0 : (splitRatio ?? 0)),
        price: (data.type === "purchase" || data.type === "sell" || data.type === "deposit" || data.type === "withdrawal") ? (parseFloat(data.pricePerShare) || 0) : 0,
        fees: (data.type === "purchase" || data.type === "sell") ? (parseFloat(data.fees) || 0) : 0,
        exchange_rate: 1,
        notes: data.notes.trim() || null,
        executed_at: data.purchaseDate,
        idempotency_key: data.idempotency_key ?? null,
      };
      console.log("[TX-DEBUG] addTransaction payload:", payload);

      try {
        await addTransaction(payload);
        console.log("[TX-DEBUG] addTransaction SUCCESS");
        console.log("[TX-SYNC] ADD SUCCESS — dispatching transactions-changed");
      } catch (err) {
        console.error("[TX-DEBUG] addTransaction ERROR:", err);
        throw err;
      }

      await refreshAfterTransactionChange();
    }
  }

  function handleTransactionModalClose() {
    setIsTransactionModalOpen(false);
    setEditingTransaction(null);
    setInitialAsset(null);
  }

    async function openAssetMetaModal(
      ticker: string,
      assetType: string,
      id: number | null | undefined,
      provider?: string,
      providerId?: string,
      displayName?: string,
      details?: AssetDetails | null,
      forceRefresh: boolean = false,
    ) {
      setAssetDetailLoading(true);
      let resolvedDetails: AssetDetails | null = details ?? null;
      let resolvedProvider = provider || "";
      let resolvedProviderId = providerId || "";
      const clickedName = displayName || "";

      const hasCompleteIdentity = resolvedProvider.length > 0 && resolvedProviderId.length > 0;

      if (!hasCompleteIdentity) {
        try {
          const lookup = await fetchAssetLookup(ticker);
          if (lookup) {
            resolvedProvider = lookup.provider || resolvedProvider;
            resolvedProviderId = lookup.provider_id || resolvedProviderId;
            if (!id) id = lookup.id;
          }
        } catch (lookupErr) {
          console.error("[ASSET_OPEN_IDENTITY] asset lookup failed:", lookupErr);
        }
      }

      const generation = ++assetRequestGenerationRef.current;

      try {
        if (!resolvedDetails) {
          const range = getInitialRange(assetType);
          resolvedDetails = await getAssetDetails(ticker, id, range, resolvedProvider, resolvedProviderId, assetType, clickedName || undefined, forceRefresh);
          if (!resolvedDetails) {
            setAssetDetailLoading(false);
            return;
          }
        }
        if (generation !== assetRequestGenerationRef.current) {
          console.log("[STALE REQUEST] ignoring outdated asset details for", ticker, "generation=", generation);
          setAssetDetailLoading(false);
          return;
        }
        if (resolvedDetails) {
          const finalDetails = resolvedDetails;
          if (clickedName && finalDetails.asset.name !== clickedName) {
            finalDetails.asset.name = clickedName;
            finalDetails.name = clickedName;
          }
          const range = getInitialRange(assetType);
          const cacheKey = `${ticker}:${resolvedProvider}:${resolvedProviderId}:${assetType}:${range}`;
          setAssetDetailsCache(cacheKey, finalDetails);
          const points = candlesToChartPoints(finalDetails.candles);
          const historyKey = `${ticker}:${resolvedProvider}:${resolvedProviderId}:${assetType}:${range}`;
          if (points.length > 0) {
            CHART_CACHE.set(historyKey, points);
            bumpChartRevision();
          }
           setWatchlistItems((prev) =>
             prev.map((item) =>
               (item.assetId && finalDetails.asset.id === item.assetId) ||
               getAssetIdentityKey(item) === getAssetIdentityKey(finalDetails.asset)
                 ? enrichWatchlistItem(item, finalDetails)
                 : item,
             ),
           );
          setActiveAssetDetail(finalDetails);
           setActiveAssetWatchItem((prev) => {
             if (prev && ((prev.assetId && finalDetails.asset.id === prev.assetId) || getAssetIdentityKey(prev) === getAssetIdentityKey(finalDetails.asset))) {
               return { ...prev, ...finalDetails } as WatchlistItem;
             }
             return prev;
           });
          setAssetDetailHistory(points);
          setCurrentPage("search");
        }
      } catch (err) {
        if (generation !== assetRequestGenerationRef.current) {
          console.log("[STALE REQUEST] ignoring error for outdated request", ticker);
          setAssetDetailLoading(false);
          return;
        }
        console.error("[ASSET_MODAL] OPEN FAILED", err);
        console.error(
          "[ASSET_MODAL] OPEN FAILED STACK",
          err instanceof Error ? err.stack : err
        );
        console.error("Failed to open asset modal:", err);
        handleMarketDataError(err, (type, message) => {
          notify({ type, message });
        });
      } finally {
        if (generation === assetRequestGenerationRef.current) {
          setAssetDetailLoading(false);
        }
      }
    }

    function handleSearchAssetSelect(details: AssetDetails, history: ChartPoint[]) {
      setActiveAssetDetail(details);
      setAssetDetailHistory(history);
    }

  async function handleAddToWatchlist(asset: SearchableAsset) {
    console.log("[ADD CLICK]", JSON.stringify(asset, null, 2));
    const alreadyInWatchlist = watchlistItems.some((item) => getAssetIdentityKey(item) === getAssetIdentityKey(asset));
    if (alreadyInWatchlist) {
      notify({
        type: "info",
        message: `${asset.ticker} is already in your watchlist.`,
      });
      return;
    }

    try {
      console.log("[WATCHLIST ADD]", JSON.stringify({
        id: asset.id,
        ticker: asset.ticker,
        provider: asset.provider,
        providerId: asset.providerId,
      }, null, 2));
      console.log("[WATCHLIST REQUEST]", JSON.stringify({
        id: asset.id,
        ticker: asset.ticker,
        provider: asset.provider,
        providerId: asset.providerId,
      }, null, 2));
      await addToWatchlist({
        id: asset.id,
        ticker: asset.ticker,
        name: asset.name,
        assetType: asset.type,
        exchange: asset.exchange,
        provider: asset.provider,
        providerId: asset.providerId,
      });
      await fetchWatchlist();
      notify({
        type: "success",
        message: `${asset.name} added to watchlist.`,
      });
     } catch (err) {
       console.error("Failed to add to watchlist:", err);
       const norm = normalizeError(err, { operation: "add to watchlist" });
       notify({
         type: "error",
         message: norm.userMessage,
       });
    }
  }

  async function handleToggleWatchlist(asset: SearchableAsset) {
    const searchKey = getAssetIdentityKey(asset);
    const alreadyInWatchlist = watchlistItems.some((item) => getAssetIdentityKey(item) === searchKey);
    if (alreadyInWatchlist) {
      const watchlistItem = watchlistItems.find(item => getAssetIdentityKey(item) === searchKey);
      if (watchlistItem && watchlistItem.assetId != null) {
        try {
          await removeFromWatchlist(watchlistItem.assetId, asset.ticker);
          await fetchWatchlist();
          notify({
            type: "info",
            message: `${asset.name} removed from watchlist.`,
          });
        } catch (err) {
          console.error("Failed to remove from watchlist:", err);
          const norm = normalizeError(err, { operation: "remove from watchlist" });
          notify({
            type: "error",
            message: norm.userMessage,
          });
        }
      }
    } else {
      await handleAddToWatchlist(asset);
    }
  }

  return (
      <main className="zanthea-environment relative flex h-screen flex-col overflow-hidden overscroll-none text-zinc-100 antialiased">
        <TitleBar />

        <div className="relative flex flex-1 w-full overflow-hidden overscroll-none shadow-2xl">
            <div className="px-4 pt-4 sm:px-5 sm:pt-5 lg:px-8 lg:pt-8 w-full h-full flex flex-col min-h-0">
                {currentPage === "allocation" ? (
              <AllocationPage />
            ) : currentPage === "watchlist" ? (
                <Watchlist
                    items={watchlistItems}
                      onOpenItem={async (item) => {
                              setReturnToPage("watchlist");
                              const missing = getMissingFields(item);
                              const isIncomplete = missing.length > 0;
                              console.log("[WATCHLIST_REFRESH_DIAG]", {
                                ticker: item.ticker,
                                assetType: item.assetType,
                                forceRefresh: isIncomplete,
                                missingFields: missing,
                                currentPrice: item.currentPrice,
                                hasLogo: !!item.logo_url,
                                currency: item.currency,
                                hasName: !!(item.fullName || item.name),
                              });
                              await openAssetMetaModal(item.ticker, item.assetType, item.assetId, item.provider, item.providerId || item.provider_id, item.name || item.ticker, null, isIncomplete);
                          }}
                    onRemove={async (id) => {
                      const item = watchlistItems.find(w => w.assetId === id);
                      await removeFromWatchlist(id, item?.ticker);
                      await fetchWatchlist();
                      notify({
                        type: "info",
                        message: `${item?.name ?? "Asset"} removed from watchlist.`,
                      });
                    }}
                    onReorder={(from, to) => setWatchlistItems((s) => {
                      const arr = [...s];
                      const [moved] = arr.splice(from, 1);
                      arr.splice(to, 0, moved);
                      return arr;
                    })}
                    loading={watchlistLoading}
                    error={watchlistError}
                />
            ) : currentPage === "transactions" ? (
                <TransactionsPage
                    records={transactionItems}
                    onNewTransaction={openTransactionModal}
                    onEditTransaction={openTransactionModal}
                    onRemoveTransactions={async (ids) => {
                      await removeTransactions(ids)
                        .then(() => { console.log("returned remove_transactions"); })
                        .catch(err => { console.error("remove_transactions", err); throw err; });
                      console.log("[TX-SYNC] DELETE SUCCESS — dispatching transactions-changed");
                      await refreshAfterTransactionChange();
                      notify({
                        type: "success",
                        message: `${ids.length} transaction${ids.length > 1 ? "s" : ""} deleted.`,
                      });
                    }}
                    loading={transactionsLoading}
                    error={transactionsError}
                />
            ) : currentPage === "performance" ? (
                <PerformancePage
                    canonicalPortfolioId={canonicalPortfolioId}
                    refreshHistoryKey={refreshHistoryKey}
                />
            ) : currentPage === "settings" ? (
            <SettingsPage
                onNotification={notify}
                onLockVault={auth.logout}
                onImportSuccess={refreshAfterTransactionChange}
            />
          ) : currentPage === "search" ? (
              activeAssetDetail ? (
                  <AssetDetailPage
                      ref={assetDetailPageRef}
                      asset={activeAssetDetail}
                      initialHistory={assetDetailHistory}
                      isLoadingHistory={assetDetailLoading}
                       onBack={() => {
                           setActiveAssetDetail(null);
                           setActiveAssetWatchItem(null);
                           setAssetDetailHistory(null);
                           const target = returnToPage ?? "search";
                           setReturnToPage(null);
                           navigateToPage(target);
                       }}
                       onNavigateAway={() => {
                           setActiveAssetDetail(null);
                           setActiveAssetWatchItem(null);
                           setAssetDetailHistory(null);
                           navigateToPage("search");
                       }}
                      isWatchlisted={watchlistItems.some(
                        (w) =>
                          w.assetId != null &&
                          w.assetId === activeAssetDetail.asset.id
                      )}
                      onAddToWatchlist={async () => {
                          const asset = activeAssetWatchItem || (activeAssetDetail && {
                              id: activeAssetDetail.asset.id,
                              ticker: activeAssetDetail.asset.ticker,
                              name: activeAssetDetail.asset.name,
                              assetType: activeAssetDetail.asset.asset_type,
                              exchange: activeAssetDetail.asset.exchange,
                              provider: activeAssetDetail.provider || activeAssetDetail.asset.provider,
                              providerId: activeAssetDetail.providerId || activeAssetDetail.asset.providerId,
                          } as any);
                          if (!asset) return;
                          await addToWatchlist({
                              id: activeAssetWatchItem ? activeAssetWatchItem.assetId : asset.id,
                              ticker: asset.ticker,
                              name: asset.name,
                              assetType: asset.assetType || asset.asset_type,
                              exchange: asset.exchange,
                              provider: activeAssetWatchItem ? (activeAssetWatchItem.provider || activeAssetWatchItem.provider_id) : (asset.provider || asset.providerId),
                              providerId: activeAssetWatchItem ? (activeAssetWatchItem.providerId || activeAssetWatchItem.provider_id) : asset.providerId,
                          });
                      }}
                      onRemoveFromWatchlist={async () => {
                         if (activeAssetDetail.asset.id == null) return;
                         await removeFromWatchlist(activeAssetDetail.asset.id, activeAssetDetail.asset.ticker);
                       }}
                      onRefreshWatchlist={async () => {
                          await fetchWatchlist();
                      }}
                      showNotification={(type, message) => {
                          notify({ type, message });
                      }}
                  />
              ) : (
                  <SearchPage
                      onSelectAsset={handleSearchAssetSelect}
                      onAddToWatchlist={handleAddToWatchlist}
                      onToggleWatchlist={handleToggleWatchlist}
                      watchlistItems={watchlistItems}
                      onOpenAssetMeta={(ticker, assetType, id, provider, providerId, displayName, details) => {
                          setReturnToPage("search");
                          return openAssetMetaModal(ticker, assetType, id, provider, providerId, displayName, details);
                      }}
                   />
           )
         ) : currentPage === "graph_comparison" ? (
               <GraphComparisonPage />
          ) : currentPage === "analyst" ? (
              <div className="flex h-full w-full items-center justify-center text-zinc-500">
                  Analyst page coming soon
              </div>
          ) : (
                <DashboardPage
                    selectedTimeRange={selectedTimeRange}
                    setSelectedTimeRange={setSelectedTimeRange}
                    onInfoModalOpen={() => setIsInfoModalOpen(true)}
                    dashboardData={dashboardData}
                    onRefresh={refreshDashboard}
                    refreshHistoryKey={refreshHistoryKey}
                    availableTimeRanges={availableTimeRanges}
                    canonicalPortfolioId={canonicalPortfolioId}
                    positions={positions}
                    positionsLoading={positionsLoading}
                    watchlistItems={watchlistItems}
                    watchlistLoading={watchlistLoading}
                     onOpenAsset={async (item) => {
                         setReturnToPage("dashboard");
                         const isIncomplete = getMissingFields(item).length > 0;
                         await openAssetMetaModal(item.ticker, item.assetType, item.assetId, item.provider, item.providerId || item.provider_id, item.name || item.ticker, null, isIncomplete);
                     }}
                     onOpenPosition={async (position) => {
                         setReturnToPage("dashboard");
                         await openAssetMetaModal(position.asset_id, position.asset_type, null, undefined, undefined, position.name);
                     }}
                       userName={profile?.username || "User"}
                       onOpenPerformance={() => setCurrentPage("performance")}
                       onAddPosition={() => openTransactionModal()}
                       onSearchTicker={() => setIsSearchModalOpen(true)}
                       onImportCsv={() => setCurrentPage("settings")}
                        onAddSuggested={async (asset: SuggestedAsset) => {
                            try {
                                const results = await searchAssets(asset.ticker);
                                const match = selectCanonicalAsset(results, asset);
                                openTransactionModal(undefined, match ?? undefined);
                            } catch {
                                openTransactionModal();
                            }
                        }}
                    />
          )}
        </div>
        </div>

        <FloatingNavigation
            onNavigate={navigateToPage}
            currentPage={currentPage}
            navigationKey={navigationKey}
            onSearchOpen={() => setIsSearchModalOpen(true)}
             onSearchNavigate={() => {
                if (currentPage === "search" && activeAssetDetail && assetDetailPageRef.current) {
                    assetDetailPageRef.current.triggerExit();
                } else {
                    setActiveAssetDetail(null);
                    setActiveAssetWatchItem(null);
                    setAssetDetailHistory(null);
                    navigateToPage("search");
                }
            }}
            onRefresh={refreshDashboard}
            onAddTransaction={() => openTransactionModal()}
            isRefreshing={isRefreshing}
            cooldownRemainingSecs={cooldownRemainingSecs}
        />

        <TransactionModal
            isOpen={isTransactionModalOpen}
            onClose={handleTransactionModalClose}
            onSubmit={handleTransactionSubmit}
            initialData={editingTransaction ? toTransactionFormData(editingTransaction) : null}
            initialAsset={initialAsset}
            mode={editingTransaction ? "edit" : "add"}
            onNotification={notify}
            portfolioId={canonicalPortfolioId}
        />

        <InfoModal
            isOpen={isInfoModalOpen}
            onClose={() => setIsInfoModalOpen(false)}
        />

        <SearchAssetsModal
            isOpen={isSearchModalOpen}
            onClose={() => setIsSearchModalOpen(false)}
            onSelectAsset={handleSearchAssetSelect}
            onAddToWatchlist={handleAddToWatchlist}
            onToggleWatchlist={handleToggleWatchlist}
            watchlistItems={watchlistItems}
            onOpenAssetMeta={(ticker, assetType, id, provider, providerId, displayName, details) => {
                setIsSearchModalOpen(false);
                setReturnToPage("search");
                openAssetMetaModal(ticker, assetType, id, provider, providerId, displayName, details);
            }}
        />

        <NotificationToast notification={notification} isExiting={isExiting} />
      </main>
    );
}
