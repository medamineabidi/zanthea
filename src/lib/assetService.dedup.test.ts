import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/api/assets", () => ({
  searchAssets: vi.fn((_query: string, signal?: AbortSignal) => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve([]), 50);
      if (signal) {
        const onAbort = () => {
          clearTimeout(timer);
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        };
        if (signal.aborted) onAbort();
        else signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }),
}));

describe("searchAssets dedup cancellation", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("shares a single request for identical queries", async () => {
    const { searchAssets } = await import("@/lib/assetService");
    const p1 = searchAssets("abc");
    const p2 = searchAssets("abc");
    expect(p1).toBe(p2);
    await Promise.all([p1, p2]);
  });

  it("does not abort shared request when one consumer aborts", async () => {
    const { searchAssets } = await import("@/lib/assetService");
    const c1 = new AbortController();
    const c2 = new AbortController();
    const p1 = searchAssets("def", c1.signal);
    const p2 = searchAssets("def", c2.signal);
    expect(p1).toBe(p2);
    c1.abort();
    await expect(p2).resolves.toBeDefined();
  });

  it("rejects all when every consumer aborts", async () => {
    const { searchAssets } = await import("@/lib/assetService");
    const c1 = new AbortController();
    const c2 = new AbortController();
    const p1 = searchAssets("ghi", c1.signal);
    const p2 = searchAssets("ghi", c2.signal);
    c1.abort();
    c2.abort();
    await expect(p1).rejects.toBeTruthy();
    await expect(p2).rejects.toBeTruthy();
  });
});