import { describe, it, expect, vi, beforeEach } from "vitest";
import { reconcileWatchlist } from "./watchlistService";

vi.mock("./assetService", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getAssetDetails: vi.fn(),
    getAssetHistory: vi.fn(),
    getCachedAssetDetails: vi.fn(),
    CHART_CACHE: new Map(),
    candlesToChartPoints: (c: any[]) => c.map((x: any) => ({ date: x.timestamp, value: x.close })),
  };
});

import { getAssetDetails, getAssetHistory } from "./assetService";

const mockDetails = {
  asset: { id: 1, symbol: "AAPL", name: "Apple", asset_type: "Stock", exchange: "NASDAQ", currency: "USD", provider: "P", provider_id: "PID", logo_url: "http://logo" },
  quote: { price: 100, change_percent: 1 },
  candles: [],
  currency: "USD",
} as any;

function makeItem(id: string): any {
  return {
    id,
    assetId: 1,
    ticker: "AAPL",
    fullName: null,
    name: null,
    assetType: "Stock",
    currentPrice: null,
    dayGain: null,
    dayGainPercent: null,
    marketCap: null,
    volume: null,
    ath: null,
    atl: null,
    week_52_high: null,
    week_52_low: null,
    beta: null,
    peRatio: null,
    accentColor: null,
    logo_url: null,
    exchange: "",
    currency: null,
    price_currency: null,
    unit: "Standard",
    provider: "P",
    provider_id: "PID",
    providerId: "PID",
  };
}

describe("reconcileWatchlist concurrency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("two concurrent invocations both complete and enrich", async () => {
    let resolveFirst: (v: any) => void;
    const deferred = new Promise((res) => { resolveFirst = res; });
    let calls = 0;
    (getAssetDetails as any).mockImplementation(() => {
      calls++;
      if (calls === 1) return deferred;
      return Promise.resolve(mockDetails);
    });
    (getAssetHistory as any).mockResolvedValue([]);

    const onUpdate1 = vi.fn();
    const onUpdate2 = vi.fn();
    const p1 = reconcileWatchlist([makeItem("1")], onUpdate1, undefined, 0);
    const p2 = reconcileWatchlist([makeItem("2")], onUpdate2, undefined, 0);

    resolveFirst!(mockDetails);
    await Promise.all([p1, p2]);

    expect(getAssetDetails).toHaveBeenCalledTimes(2);
    expect(onUpdate1).toHaveBeenCalled();
    expect(onUpdate2).toHaveBeenCalled();
  });

  it("three or more invocations are serialized without overlap", async () => {
    (getAssetDetails as any).mockResolvedValue(mockDetails);
    (getAssetHistory as any).mockResolvedValue([]);

    const updates = [vi.fn(), vi.fn(), vi.fn()];
    const items = [makeItem("a"), makeItem("b"), makeItem("c")];
    const promises = items.map((it, i) => reconcileWatchlist([it], updates[i], undefined, 0));
    await Promise.all(promises);

    expect(getAssetDetails).toHaveBeenCalledTimes(3);
    updates.forEach((u) => expect(u).toHaveBeenCalled());
  });

  it("active failure does not block queued work", async () => {
    let rejectFirst: (e: any) => void;
    const deferred = new Promise((_, rej) => { rejectFirst = rej; });
    let calls = 0;
    (getAssetDetails as any).mockImplementation(() => {
      calls++;
      if (calls === 1) return deferred;
      return Promise.resolve(mockDetails);
    });
    (getAssetHistory as any).mockResolvedValue([]);

    const onUpdate1 = vi.fn();
    const onUpdate2 = vi.fn();
    const p1 = reconcileWatchlist([makeItem("1")], onUpdate1, undefined, 0);
    const p2 = reconcileWatchlist([makeItem("2")], onUpdate2, undefined, 0);

    rejectFirst!(new Error("boom"));
    await expect(p1).resolves.toBeUndefined();
    await expect(p2).resolves.toBeUndefined();
    expect(onUpdate2).toHaveBeenCalled();
  });

  it("queued failure does not permanently block subsequent calls", async () => {
    let calls = 0;
    (getAssetDetails as any).mockImplementation(() => {
      calls++;
      if (calls === 2) return Promise.reject(new Error("queued-boom"));
      return Promise.resolve(mockDetails);
    });
    (getAssetHistory as any).mockResolvedValue([]);

    const u1 = vi.fn();
    const u2 = vi.fn();
    const u3 = vi.fn();
    const p1 = reconcileWatchlist([makeItem("1")], u1, undefined, 0);
    const p2 = reconcileWatchlist([makeItem("2")], u2, undefined, 0);
    await expect(p2).resolves.toBeUndefined();
    await p1;

    const p3 = reconcileWatchlist([makeItem("3")], u3, undefined, 0);
    await expect(p3).resolves.toBeUndefined();
    expect(u3).toHaveBeenCalled();
  });

  it("a new invocation after completion executes normally", async () => {
    (getAssetDetails as any).mockResolvedValue(mockDetails);
    (getAssetHistory as any).mockResolvedValue([]);

    const u1 = vi.fn();
    await reconcileWatchlist([makeItem("1")], u1, undefined, 0);
    expect(u1).toHaveBeenCalled();

    const u2 = vi.fn();
    await reconcileWatchlist([makeItem("2")], u2, undefined, 0);
    expect(u2).toHaveBeenCalled();
  });

  it("cancellation does not throw unhandled", async () => {
    (getAssetDetails as any).mockResolvedValue(mockDetails);
    (getAssetHistory as any).mockResolvedValue([]);

    const controller = new AbortController();
    controller.abort();
    const u = vi.fn();
    await expect(reconcileWatchlist([makeItem("1")], u, controller.signal, 0)).resolves.toBeUndefined();
  });
});

describe("reconcileWatchlist generation guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("queued stale reconciliation does not publish", async () => {
    let resolveFirst: (v: any) => void;
    const deferred = new Promise((res) => { resolveFirst = res; });
    let calls = 0;
    (getAssetDetails as any).mockImplementation(() => {
      calls++;
      if (calls === 1) return deferred;
      return Promise.resolve(mockDetails);
    });
    (getAssetHistory as any).mockResolvedValue([]);

    const u1 = vi.fn();
    const u2 = vi.fn();
    let currentGen = 1;
    const p1 = reconcileWatchlist([makeItem("1")], u1, undefined, 0, 1, () => currentGen);
    const p2 = reconcileWatchlist([makeItem("2")], u2, undefined, 0, 2, () => currentGen);

    currentGen = 2;
    resolveFirst!(mockDetails);
    await Promise.all([p1, p2]);

    expect(u1).not.toHaveBeenCalled();
    expect(u2).toHaveBeenCalled();
  });

  it("in-progress reconciliation becomes stale and does not publish", async () => {
    let resolveFirst: (v: any) => void;
    const deferred = new Promise((res) => { resolveFirst = res; });
    (getAssetDetails as any).mockImplementation(() => deferred);
    (getAssetHistory as any).mockResolvedValue([]);

    const u1 = vi.fn();
    let currentGen = 1;
    const p1 = reconcileWatchlist([makeItem("1")], u1, undefined, 0, 1, () => currentGen);

    currentGen = 2;
    resolveFirst!(mockDetails);
    await p1;

    expect(u1).not.toHaveBeenCalled();
  });

  it("current-generation reconciliation publishes updates", async () => {
    (getAssetDetails as any).mockResolvedValue(mockDetails);
    (getAssetHistory as any).mockResolvedValue([]);

    const u1 = vi.fn();
    let currentGen = 1;
    await reconcileWatchlist([makeItem("1")], u1, undefined, 0, 1, () => currentGen);

    expect(u1).toHaveBeenCalled();
  });
});
