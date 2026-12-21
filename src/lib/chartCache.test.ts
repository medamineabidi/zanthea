import { describe, it, expect, beforeEach } from "vitest";
import { CHART_CACHE } from "./assetService";

describe("CHART_CACHE LRU", () => {
  beforeEach(() => {
    CHART_CACHE.clear();
  });

  it("capacity never exceeds 500", () => {
    for (let i = 0; i < 505; i++) {
      CHART_CACHE.set(`k${i}`, [{ date: "d", value: i }]);
    }
    expect(CHART_CACHE.size).toBe(500);
  });

  it("insertion beyond capacity evicts least recently used", () => {
    for (let i = 0; i < 500; i++) {
      CHART_CACHE.set(`k${i}`, [{ date: "d", value: i }]);
    }
    // access k0 to make it recently used
    CHART_CACHE.get("k0");
    // insert new key, should evict k1 (LRU), not k0
    CHART_CACHE.set("new", [{ date: "d", value: 999 }]);
    expect(CHART_CACHE.has("k0")).toBe(true);
    expect(CHART_CACHE.has("k1")).toBe(false);
    expect(CHART_CACHE.has("new")).toBe(true);
  });

  it("updating existing key updates recency", () => {
    for (let i = 0; i < 500; i++) {
      CHART_CACHE.set(`k${i}`, [{ date: "d", value: i }]);
    }
    CHART_CACHE.set("k0", [{ date: "d", value: 42 }]); // update
    CHART_CACHE.set("new", [{ date: "d", value: 999 }]);
    expect(CHART_CACHE.has("k0")).toBe(true);
    expect(CHART_CACHE.get("k0")![0].value).toBe(42);
    expect(CHART_CACHE.has("k1")).toBe(false);
  });

  it("asset types remain isolated", () => {
    CHART_CACHE.set("AAPL:stock", [{ date: "d", value: 1 }]);
    CHART_CACHE.set("AAPL:crypto", [{ date: "d", value: 2 }]);
    expect(CHART_CACHE.get("AAPL:stock")![0].value).toBe(1);
    expect(CHART_CACHE.get("AAPL:crypto")![0].value).toBe(2);
  });

  it("delete and clear work", () => {
    CHART_CACHE.set("a", [{ date: "d", value: 1 }]);
    CHART_CACHE.set("b", [{ date: "d", value: 2 }]);
    expect(CHART_CACHE.delete("a")).toBe(true);
    expect(CHART_CACHE.has("a")).toBe(false);
    CHART_CACHE.clear();
    expect(CHART_CACHE.size).toBe(0);
  });
});
