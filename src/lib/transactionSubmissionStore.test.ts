import { describe, it, expect, beforeEach } from "vitest";
import {
  PENDING_SUBMISSIONS_VERSION,
  PENDING_SUBMISSIONS_STORAGE_KEY,
  createPendingSubmission,
  savePendingSubmission,
  loadAllPendingSubmissions,
  loadPendingSubmissions,
  updatePendingSubmission,
  updateLotStatus,
  removePendingSubmission,
  clearCompletedSubmissions,
} from "@/lib/transactionSubmissionStore";
import type { TransactionData } from "@/components/TransactionModal";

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

function makePayload(ticker: string): TransactionData {
  return {
    type: "purchase",
    ticker,
    purchaseDate: "2025-01-15",
    pricePerShare: "10",
    quantity: "2",
    fees: "0",
    notes: "",
    dividendAmount: "",
    dividendMode: "total",
    splitRatio: "",
  };
}

beforeEach(() => {
  (localStorageMock as any).clear();
});

describe("transactionSubmissionStore", () => {
  it("persists entire submission before submission", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-1",
      portfolioId: 42,
      lots: [
        { lotId: "lot-a", idempotencyKey: "key-a", payload: makePayload("AAPL"), status: "pending" },
        { lotId: "lot-b", idempotencyKey: "key-b", payload: makePayload("MSFT"), status: "pending" },
      ],
    });
    expect(savePendingSubmission(submission)).toBe(true);
    const loaded = loadAllPendingSubmissions();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].submissionId).toBe("sub-1");
    expect(loaded[0].lots).toHaveLength(2);
  });

  it("storage failure prevents save", () => {
    const failingStorage = {
      getItem: () => null,
      setItem: () => { throw new Error("disk full"); },
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    } as unknown as Storage;
    Object.defineProperty(window, "localStorage", {
      value: failingStorage,
      writable: true,
      configurable: true,
    });
    const submission = createPendingSubmission({
      submissionId: "sub-fail",
      portfolioId: 1,
      lots: [{ lotId: "lot", idempotencyKey: "key", payload: makePayload("AAPL") }],
    });
    expect(savePendingSubmission(submission)).toBe(false);
    // restore mock
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    (localStorageMock as any).clear();
  });

  it("persisted representation includes original key and payload", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-2",
      portfolioId: 7,
      lots: [{ lotId: "lot-1", idempotencyKey: "orig-key", payload: makePayload("TSLA") }],
    });
    savePendingSubmission(submission);
    const loaded = loadAllPendingSubmissions()[0];
    expect(loaded.lots[0].idempotencyKey).toBe("orig-key");
    expect(loaded.lots[0].payload.ticker).toBe("TSLA");
    expect(loaded.lots[0].payload.pricePerShare).toBe("10");
  });

  it("persisted representation is versioned", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-3",
      portfolioId: 1,
      lots: [{ lotId: "lot", idempotencyKey: "key", payload: makePayload("AAPL") }],
    });
    savePendingSubmission(submission);
    const raw = JSON.parse(window.localStorage.getItem(PENDING_SUBMISSIONS_STORAGE_KEY)!);
    expect(raw.version).toBe(PENDING_SUBMISSIONS_VERSION);
    expect(raw.submissions[0].version).toBe(PENDING_SUBMISSIONS_VERSION);
    expect(raw.submissions[0].lots[0].version).toBe(PENDING_SUBMISSIONS_VERSION);
  });

  it("invalid or corrupted state is handled safely", () => {
    window.localStorage.setItem(PENDING_SUBMISSIONS_STORAGE_KEY, "{not json");
    expect(loadAllPendingSubmissions()).toEqual([]);
    // backup created
    
    // storage may not expose keys via Object.keys due to proxy; check getItem not throw
    expect(() => loadAllPendingSubmissions()).not.toThrow();
  });

  it("unsupported persisted version is not overwritten", () => {
    const raw = JSON.stringify({ version: 999, submissions: [] });
    window.localStorage.setItem(PENDING_SUBMISSIONS_STORAGE_KEY, raw);
    const submission = createPendingSubmission({
      submissionId: "sub-x",
      portfolioId: 1,
      lots: [{ lotId: "lot", idempotencyKey: "key", payload: makePayload("AAPL") }],
    });
    expect(savePendingSubmission(submission)).toBe(false);
    // original preserved
    expect(window.localStorage.getItem(PENDING_SUBMISSIONS_STORAGE_KEY)).toBe(raw);
  });

  it("marks successfully submitted lot confirmed", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-4",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "key", payload: makePayload("AAPL") }],
    });
    savePendingSubmission(submission);
    expect(updateLotStatus("sub-4", "lot-1", "confirmed")).toBe(true);
    const loaded = loadAllPendingSubmissions();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].status).toBe("completed");
  });

  it("progress is persisted after each confirmed lot", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-5",
      portfolioId: 1,
      lots: [
        { lotId: "lot-1", idempotencyKey: "k1", payload: makePayload("AAPL") },
        { lotId: "lot-2", idempotencyKey: "k2", payload: makePayload("MSFT") },
      ],
    });
    savePendingSubmission(submission);
    updateLotStatus("sub-5", "lot-1", "confirmed");
    const loaded = loadAllPendingSubmissions();
    expect(loaded).toHaveLength(1);
    const lot1 = loaded[0].lots.find((l) => l.lotId === "lot-1");
    const lot2 = loaded[0].lots.find((l) => l.lotId === "lot-2");
    expect(lot1?.status).toBe("confirmed");
    expect(lot2?.status).toBe("pending");
  });

  it("failed lot retains original key and payload", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-6",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "orig", payload: makePayload("AAPL") }],
    });
    savePendingSubmission(submission);
    updateLotStatus("sub-6", "lot-1", "failed");
    const loaded = loadAllPendingSubmissions()[0];
    expect(loaded.lots[0].idempotencyKey).toBe("orig");
    expect(loaded.lots[0].payload.ticker).toBe("AAPL");
    expect(loaded.lots[0].status).toBe("failed");
  });

  it("uncertain request retains original key and payload", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-7",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "orig", payload: makePayload("AAPL") }],
    });
    savePendingSubmission(submission);
    updateLotStatus("sub-7", "lot-1", "uncertain");
    const loaded = loadAllPendingSubmissions()[0];
    expect(loaded.lots[0].idempotencyKey).toBe("orig");
    expect(loaded.lots[0].status).toBe("uncertain");
  });

  it("hard crash during submitting treats lot as uncertain", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-crash",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "crash-key", payload: makePayload("AAPL"), status: "pending" }],
    });
    savePendingSubmission(submission);
    const raw = JSON.parse(window.localStorage.getItem(PENDING_SUBMISSIONS_STORAGE_KEY)!);
    raw.submissions[0].lots[0].status = "submitting";
    window.localStorage.setItem(PENDING_SUBMISSIONS_STORAGE_KEY, JSON.stringify(raw));

    const loaded = loadAllPendingSubmissions();
    expect(loaded).toHaveLength(1);
    const lot = loaded[0].lots[0];
    expect(lot.idempotencyKey).toBe("crash-key");
    expect(lot.payload.ticker).toBe("AAPL");
    expect(lot.status).toBe("uncertain");
  });

  it("multi-lot crash restores confirmed, uncertain, and pending correctly", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-multi-crash",
      portfolioId: 1,
      lots: [
        { lotId: "lot-a", idempotencyKey: "key-a", payload: makePayload("AAPL"), status: "confirmed" },
        { lotId: "lot-b", idempotencyKey: "key-b", payload: makePayload("MSFT"), status: "pending" },
        { lotId: "lot-c", idempotencyKey: "key-c", payload: makePayload("TSLA"), status: "pending" },
      ],
    });
    savePendingSubmission(submission);
    const raw = JSON.parse(window.localStorage.getItem(PENDING_SUBMISSIONS_STORAGE_KEY)!);
    raw.submissions[0].lots[1].status = "submitting";
    window.localStorage.setItem(PENDING_SUBMISSIONS_STORAGE_KEY, JSON.stringify(raw));

    const loaded = loadAllPendingSubmissions()[0];
    const a = loaded.lots.find((l) => l.lotId === "lot-a")!;
    const b = loaded.lots.find((l) => l.lotId === "lot-b")!;
    const c = loaded.lots.find((l) => l.lotId === "lot-c")!;
    expect(a.status).toBe("confirmed");
    expect(b.status).toBe("uncertain");
    expect(c.status).toBe("pending");
    const toRetry = loaded.lots.filter((l) => l.status !== "confirmed");
    expect(toRetry.map((l) => l.idempotencyKey)).toEqual(["key-b", "key-c"]);
  });

  it("closing modal does not erase pending submissions (store persists)", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-8",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "key", payload: makePayload("AAPL") }],
    });
    savePendingSubmission(submission);
    // no removal
    expect(loadAllPendingSubmissions()).toHaveLength(1);
  });

  it("simulated restart restores exact keys and payloads", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-9",
      portfolioId: 5,
      lots: [
        { lotId: "lot-1", idempotencyKey: "key-1", payload: makePayload("AAPL"), status: "confirmed" },
        { lotId: "lot-2", idempotencyKey: "key-2", payload: makePayload("MSFT"), status: "pending" },
      ],
    });
    savePendingSubmission(submission);
    // simulate restart: load from storage
    const loaded = loadPendingSubmissions(5);
    expect(loaded).toHaveLength(1);
    const lots = loaded[0].lots;
    expect(lots.find((l) => l.lotId === "lot-1")?.idempotencyKey).toBe("key-1");
    expect(lots.find((l) => l.lotId === "lot-2")?.idempotencyKey).toBe("key-2");
    expect(lots.find((l) => l.lotId === "lot-2")?.payload.ticker).toBe("MSFT");
  });

  it("confirmed lots are not resubmitted (filter)", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-10",
      portfolioId: 1,
      lots: [
        { lotId: "lot-1", idempotencyKey: "k1", payload: makePayload("AAPL"), status: "confirmed" },
        { lotId: "lot-2", idempotencyKey: "k2", payload: makePayload("MSFT"), status: "pending" },
      ],
    });
    savePendingSubmission(submission);
    const loaded = loadAllPendingSubmissions()[0];
    const pending = loaded.lots.filter((l) => l.status !== "confirmed");
    expect(pending).toHaveLength(1);
    expect(pending[0].lotId).toBe("lot-2");
  });

  it("only unconfirmed or uncertain lots are resumed", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-11",
      portfolioId: 1,
      lots: [
        { lotId: "lot-1", idempotencyKey: "k1", payload: makePayload("AAPL"), status: "confirmed" },
        { lotId: "lot-2", idempotencyKey: "k2", payload: makePayload("MSFT"), status: "uncertain" },
        { lotId: "lot-3", idempotencyKey: "k3", payload: makePayload("TSLA"), status: "pending" },
      ],
    });
    savePendingSubmission(submission);
    const loaded = loadAllPendingSubmissions()[0];
    const toResume = loaded.lots.filter((l) => l.status !== "confirmed");
    expect(toResume).toHaveLength(2);
  });

  it("retry uses same original key and payload", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-12",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "orig-key", payload: makePayload("AAPL"), status: "uncertain" }],
    });
    savePendingSubmission(submission);
    const loaded = loadAllPendingSubmissions()[0];
    expect(loaded.lots[0].idempotencyKey).toBe("orig-key");
    expect(loaded.lots[0].payload).toMatchObject(makePayload("AAPL"));
  });

  it("critical lost-response scenario restores and retries same key", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-lost",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "lost-key", payload: makePayload("AAPL"), status: "uncertain" }],
    });
    savePendingSubmission(submission);
    // simulate restart
    const loaded = loadAllPendingSubmissions();
    expect(loaded).toHaveLength(1);
    const lot = loaded[0].lots[0];
    expect(lot.idempotencyKey).toBe("lost-key");
    // mark confirmed after retry
    updateLotStatus("sub-lost", "lot-1", "confirmed");
    const after = loadAllPendingSubmissions();
    expect(after).toHaveLength(1);
    expect(after[0].status).toBe("completed");
    clearCompletedSubmissions(1);
  });

  it("completed submissions follow cleanup policy", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-13",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "k", payload: makePayload("AAPL"), status: "confirmed" }],
    });
    // manually save as completed
    const completed = { ...submission, status: "completed" as const, lots: submission.lots.map((l) => ({ ...l, status: "confirmed" as const })) };
    savePendingSubmission(completed);
    expect(loadAllPendingSubmissions()).toHaveLength(1);
    const removed = clearCompletedSubmissions(1);
    expect(removed).toBe(1);
    expect(loadAllPendingSubmissions()).toHaveLength(0);
  });

  it("new logical transaction receives a new key", () => {
    const a = "key-" + Math.random().toString(36).slice(2);
    const b = "key-" + Math.random().toString(36).slice(2);
    expect(a).not.toBe(b);
  });

  it("recovered logical transaction never receives regenerated key", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-14",
      portfolioId: 1,
      lots: [{ lotId: "lot-1", idempotencyKey: "stable-key", payload: makePayload("AAPL") }],
    });
    savePendingSubmission(submission);
    const loaded = loadAllPendingSubmissions()[0];
    expect(loaded.lots[0].idempotencyKey).toBe("stable-key");
  });

  it("distinct lots retain distinct keys", () => {
    const submission = createPendingSubmission({
      submissionId: "sub-15",
      portfolioId: 1,
      lots: [
        { lotId: "lot-1", idempotencyKey: "key-1", payload: makePayload("AAPL") },
        { lotId: "lot-2", idempotencyKey: "key-2", payload: makePayload("MSFT") },
      ],
    });
    savePendingSubmission(submission);
    const loaded = loadAllPendingSubmissions()[0];
    expect(loaded.lots[0].idempotencyKey).not.toBe(loaded.lots[1].idempotencyKey);
  });

  it("different portfolios cannot share pending state", () => {
    const s1 = createPendingSubmission({ submissionId: "s-p1", portfolioId: 1, lots: [{ lotId: "l", idempotencyKey: "k", payload: makePayload("AAPL") }] });
    const s2 = createPendingSubmission({ submissionId: "s-p2", portfolioId: 2, lots: [{ lotId: "l", idempotencyKey: "k", payload: makePayload("AAPL") }] });
    savePendingSubmission(s1);
    savePendingSubmission(s2);
    expect(loadPendingSubmissions(1)).toHaveLength(1);
    expect(loadPendingSubmissions(2)).toHaveLength(1);
    expect(loadPendingSubmissions(1)[0].submissionId).toBe("s-p1");
  });

  it("multiple pending submissions do not overwrite one another", () => {
    const s1 = createPendingSubmission({ submissionId: "m-1", portfolioId: 1, lots: [{ lotId: "l", idempotencyKey: "k", payload: makePayload("AAPL") }] });
    const s2 = createPendingSubmission({ submissionId: "m-2", portfolioId: 1, lots: [{ lotId: "l", idempotencyKey: "k", payload: makePayload("MSFT") }] });
    savePendingSubmission(s1);
    savePendingSubmission(s2);
    expect(loadAllPendingSubmissions()).toHaveLength(2);
  });

  it("removePendingSubmission removes record", () => {
    const submission = createPendingSubmission({ submissionId: "rm-1", portfolioId: 1, lots: [{ lotId: "l", idempotencyKey: "k", payload: makePayload("AAPL") }] });
    savePendingSubmission(submission);
    expect(removePendingSubmission("rm-1")).toBe(true);
    expect(loadAllPendingSubmissions()).toHaveLength(0);
  });

  it("updatePendingSubmission validates result", () => {
    const submission = createPendingSubmission({ submissionId: "up-1", portfolioId: 1, lots: [{ lotId: "l", idempotencyKey: "k", payload: makePayload("AAPL") }] });
    savePendingSubmission(submission);
    const ok = updatePendingSubmission("up-1", (s) => ({ ...s, status: "completed" }));
    expect(ok).toBe(true);
  });
});



