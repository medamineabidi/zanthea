import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAuth } from "@/hooks/useAuth";

vi.mock("@/api/vault", () => ({
  getVaultStatus: vi.fn(),
  createVault: vi.fn(() => Promise.resolve("job-1")),
  pollVaultCreationStatus: vi.fn(() => new Promise(() => {})),
  unlockVault: vi.fn(),
  lockVault: vi.fn(),
  }));

vi.mock("@/lib/appError", () => ({
  normalizeError: vi.fn(() => ({ userMessage: "err", userAction: null })),
}));

describe("useAuth cancellation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns false when unmounted during creation", async () => {
    const { result, unmount } = renderHook(() => useAuth());
    let promise!: Promise<boolean>;
    act(() => {
      promise = result.current.create("u", "p");
    });
    unmount();
    await expect(promise).resolves.toBeFalsy();
  });
});
