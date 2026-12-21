import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("api client signal composition", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it("aborts when caller signal is already aborted", async () => {
    globalThis.fetch = vi.fn((_url: any, init: any) => {
      if (init.signal.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        return Promise.reject(err);
      }
      return new Promise(() => {});
    }) as any;
    const { api } = await import("@/api/client");
    const controller = new AbortController();
    controller.abort();
    await expect(api.get("/x", { signal: controller.signal })).rejects.toBeTruthy();
  });

  it("aborts when caller signal aborts during request", async () => {
    globalThis.fetch = vi.fn((_url: any, init: any) => {
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }) as any;
    const { api } = await import("@/api/client");
    const controller = new AbortController();
    const promise = api.get("/x", { signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toBeTruthy();
  });

  it("times out when no external signal is supplied", async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn((_url: any, init: any) => {
      return new Promise((_resolve, reject) => {
        if (init.signal.aborted) {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
          return;
        }
        init.signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }) as any;
    const { api } = await import("@/api/client");
    const promise = api.get("/x");
    vi.advanceTimersByTime(120000);
    await expect(promise).rejects.toBeTruthy();
  });

  it("times out even when an external signal is supplied", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    globalThis.fetch = vi.fn((_url: any, init: any) => {
      return new Promise((_resolve, reject) => {
        if (init.signal.aborted) {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
          return;
        }
        init.signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }) as any;
    const { api } = await import("@/api/client");
    const promise = api.get("/x", { signal: controller.signal });
    vi.advanceTimersByTime(120000);
    await expect(promise).rejects.toBeTruthy();
  });
});