import type { TransactionData } from "@/components/TransactionModal";

export const PENDING_SUBMISSIONS_STORAGE_KEY = "zanthea.pendingTransactionSubmissions";
export const PENDING_SUBMISSIONS_VERSION = 1;

export type PendingLotStatus = "pending" | "submitting" | "confirmed" | "failed" | "uncertain";
export type PendingSubmissionStatus = "pending" | "in_progress" | "completed" | "failed";

export interface PersistedTransactionLot {
  version: number;
  lotId: string;
  idempotencyKey: string;
  payload: TransactionData;
  status: PendingLotStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedTransactionSubmission {
  version: number;
  submissionId: string;
  portfolioId: number | null;
  createdAt: string;
  updatedAt: string;
  status: PendingSubmissionStatus;
  lots: PersistedTransactionLot[];
}

interface StorageContainer {
  version: number;
  submissions: PersistedTransactionSubmission[];
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    // Ignore.
  }
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    // Ignore.
  }
  return null;
}
function nowIso(): string {
  return new Date().toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidLot(value: unknown): value is PersistedTransactionLot {
  if (!isRecord(value)) return false;
  if (value.version !== PENDING_SUBMISSIONS_VERSION) return false;
  if (typeof value.lotId !== "string" || value.lotId.length === 0) return false;
  if (typeof value.idempotencyKey !== "string" || value.idempotencyKey.length === 0) return false;
  if (!isRecord(value.payload)) return false;
  if (typeof value.status !== "string") return false;
  if (!["pending", "submitting", "confirmed", "failed", "uncertain"].includes(value.status)) return false;
  if (typeof value.createdAt !== "string") return false;
  if (typeof value.updatedAt !== "string") return false;
  return true;
}

function isValidSubmission(value: unknown): value is PersistedTransactionSubmission {
  if (!isRecord(value)) return false;
  if (value.version !== PENDING_SUBMISSIONS_VERSION) return false;
  if (typeof value.submissionId !== "string" || value.submissionId.length === 0) return false;
  if (value.portfolioId !== null && typeof value.portfolioId !== "number") return false;
  if (typeof value.createdAt !== "string") return false;
  if (typeof value.updatedAt !== "string") return false;
  if (typeof value.status !== "string") return false;
  if (!["pending", "in_progress", "completed", "failed"].includes(value.status)) return false;
  if (!Array.isArray(value.lots) || !value.lots.every(isValidLot)) return false;
  return true;
}

function backupCorruptRaw(raw: string): void {
  try {
    const backupKey = `${PENDING_SUBMISSIONS_STORAGE_KEY}.corrupt.${Date.now()}`;
    const storage = getStorage(); if (storage) { try { storage.setItem(backupKey, raw); } catch { } }
  } catch {
    // Best effort only; never throw from backup.
  }
}

function readContainer(): StorageContainer {
  let raw: string | null = null;
  try {
    raw = getStorage()?.getItem(PENDING_SUBMISSIONS_STORAGE_KEY) ?? null;
  } catch {
    return { version: PENDING_SUBMISSIONS_VERSION, submissions: [] };
  }

  if (raw === null) {
    return { version: PENDING_SUBMISSIONS_VERSION, submissions: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    backupCorruptRaw(raw);
    try {
      getStorage()?.removeItem(PENDING_SUBMISSIONS_STORAGE_KEY);
    } catch {
      // Ignore removal failures.
    }
    return { version: PENDING_SUBMISSIONS_VERSION, submissions: [] };
  }

  if (!isRecord(parsed)) {
    backupCorruptRaw(raw);
    try {
      getStorage()?.removeItem(PENDING_SUBMISSIONS_STORAGE_KEY);
    } catch {
      // Ignore removal failures.
    }
    return { version: PENDING_SUBMISSIONS_VERSION, submissions: [] };
  }

  const version = typeof parsed.version === "number" ? parsed.version : NaN;
  const submissions = Array.isArray(parsed.submissions) ? parsed.submissions : null;

  if (!Number.isFinite(version) || submissions === null) {
    backupCorruptRaw(raw);
    try {
      getStorage()?.removeItem(PENDING_SUBMISSIONS_STORAGE_KEY);
    } catch {
      // Ignore removal failures.
    }
    return { version: PENDING_SUBMISSIONS_VERSION, submissions: [] };
  }

  // Unsupported versions are preserved untouched on disk but ignored in memory.
  if (version !== PENDING_SUBMISSIONS_VERSION) {
    return { version, submissions: [] };
  }

  const validSubmissions = submissions.filter(isValidSubmission);
  return { version, submissions: validSubmissions };
}

function readRawVersion(): number | null {
  try {
    const raw = getStorage()?.getItem(PENDING_SUBMISSIONS_STORAGE_KEY) ?? null;
    if (raw === null) return PENDING_SUBMISSIONS_VERSION;
    const parsed = JSON.parse(raw);
    if (isRecord(parsed) && typeof parsed.version === "number") return parsed.version;
    return null;
  } catch {
    return null;
  }
}

function writeContainer(submissions: PersistedTransactionSubmission[]): boolean {
  const rawVersion = readRawVersion();
  // Refuse to overwrite an incompatible/unsupported store.
  if (rawVersion !== null && rawVersion !== PENDING_SUBMISSIONS_VERSION) {
    return false;
  }

  const container: StorageContainer = {
    version: PENDING_SUBMISSIONS_VERSION,
    submissions,
  };

    const storage = getStorage();
    if (!storage) return false;
    try {
      storage.setItem(PENDING_SUBMISSIONS_STORAGE_KEY, JSON.stringify(container));
      return true;
    } catch {
      return false;
    }
}

export function loadAllPendingSubmissions(): PersistedTransactionSubmission[] {
  const container = readContainer();
  if (container.version !== PENDING_SUBMISSIONS_VERSION) {
    return [];
  }

  let changed = false;
  const normalized = container.submissions.map((submission) => {
    let submissionChanged = false;
    const lots = submission.lots.map((lot) => {
      if (lot.status === "submitting") {
        submissionChanged = true;
        return { ...lot, status: "uncertain" as PendingLotStatus, updatedAt: nowIso() };
      }
      return lot;
    });
    if (!submissionChanged) {
      return submission;
    }
    changed = true;
    return {
      ...submission,
      lots,
      status: "in_progress" as PendingSubmissionStatus,
      updatedAt: nowIso(),
    };
  });

  if (changed) {
    writeContainer(normalized);
  }

  return normalized;
}

export function loadPendingSubmissions(portfolioId?: number | null): PersistedTransactionSubmission[] {
  const all = loadAllPendingSubmissions();
  if (portfolioId === undefined) {
    return all;
  }
  return all.filter((submission) => submission.portfolioId === portfolioId);
}

export function savePendingSubmission(submission: PersistedTransactionSubmission): boolean {
  if (!isValidSubmission(submission)) {
    return false;
  }

  const all = loadAllPendingSubmissions();
  const filtered = all.filter((existing) => existing.submissionId !== submission.submissionId);
  filtered.push({
    ...submission,
    updatedAt: submission.updatedAt || nowIso(),
  });

  return writeContainer(filtered);
}

export function updatePendingSubmission(
  submissionId: string,
  updater: (submission: PersistedTransactionSubmission) => PersistedTransactionSubmission,
): boolean {
  const all = loadAllPendingSubmissions();
  const index = all.findIndex((submission) => submission.submissionId === submissionId);
  if (index === -1) {
    return false;
  }

  const updated = updater(all[index]);
  if (!isValidSubmission(updated)) {
    return false;
  }

  const next = [...all];
  next[index] = {
    ...updated,
    updatedAt: nowIso(),
  };
  return writeContainer(next);
}

export function updateLotStatus(
  submissionId: string,
  lotId: string,
  status: PendingLotStatus,
): boolean {
  return updatePendingSubmission(submissionId, (submission) => {
    const lots = submission.lots.map((lot) =>
      lot.lotId === lotId
        ? { ...lot, status, updatedAt: nowIso() }
        : lot,
    );
    const allConfirmed = lots.length > 0 && lots.every((lot) => lot.status === "confirmed");
    return {
      ...submission,
      lots,
      status: allConfirmed ? "completed" : "in_progress",
    };
  });
}

export function removePendingSubmission(submissionId: string): boolean {
  const all = loadAllPendingSubmissions();
  const next = all.filter((submission) => submission.submissionId !== submissionId);
  if (next.length === all.length) {
    return false;
  }
  return writeContainer(next);
}

export function clearCompletedSubmissions(portfolioId?: number | null): number {
  const all = loadAllPendingSubmissions();
  const toRemove = all.filter((submission) => {
    if (submission.status !== "completed") return false;
    if (portfolioId === undefined) return true;
    return submission.portfolioId === portfolioId;
  });

  if (toRemove.length === 0) {
    return 0;
  }

  const removeIds = new Set(toRemove.map((submission) => submission.submissionId));
  const next = all.filter((submission) => !removeIds.has(submission.submissionId));
  const success = writeContainer(next);
  return success ? toRemove.length : 0;
}

export function createPendingSubmission(params: {
  submissionId: string;
  portfolioId: number | null;
  lots: Array<{
    lotId: string;
    idempotencyKey: string;
    payload: TransactionData;
    status?: PendingLotStatus;
  }>;
}): PersistedTransactionSubmission {
  const createdAt = nowIso();
  return {
    version: PENDING_SUBMISSIONS_VERSION,
    submissionId: params.submissionId,
    portfolioId: params.portfolioId,
    createdAt,
    updatedAt: createdAt,
    status: "in_progress",
    lots: params.lots.map((lot) => ({
      version: PENDING_SUBMISSIONS_VERSION,
      lotId: lot.lotId,
      idempotencyKey: lot.idempotencyKey,
      payload: lot.payload,
      status: lot.status ?? "pending",
      createdAt,
      updatedAt: createdAt,
    })),
  };
}




export function markLotConfirmed(submissionId: string, lotId: string): boolean {
  return updateLotStatus(submissionId, lotId, "confirmed");
}

export function markLotUncertain(submissionId: string, lotId: string): boolean {
  return updateLotStatus(submissionId, lotId, "uncertain");
}

export function markLotFailed(submissionId: string, lotId: string): boolean {
  return updateLotStatus(submissionId, lotId, "failed");
}

export function persistPendingSubmission(submission: PersistedTransactionSubmission): boolean {
  return savePendingSubmission(submission);
}

export function deletePendingSubmission(submissionId: string): boolean {
  return removePendingSubmission(submissionId);
}

export const getPendingSubmissions = loadPendingSubmissions;
export const getPendingSubmission = loadPendingSubmissions;


