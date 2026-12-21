import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAuth, deriveAuthState } from "@/hooks/useAuth";
import type { VaultStatusResponse } from "@/api/vault";

const mockGetVaultStatus = vi.fn();

vi.mock("@/api/vault", () => ({
    getVaultStatus: (...args: unknown[]) => mockGetVaultStatus(...args),
    createVault: vi.fn(),
    pollVaultCreationStatus: vi.fn(),
    unlockVault: vi.fn(),
    lockVault: vi.fn(),
    }));

vi.mock("@/api/client", () => ({
    ApiError: class ApiErrorImpl extends Error {
        constructor(
            public status: number,
            message: string,
            public code: string | null = null,
        ) {
            super(message);
            this.name = "ApiError";
        }
    },
}));

describe("deriveAuthState", () => {
    it('returns "create" when initialized=false', () => {
        const status: VaultStatusResponse = { initialized: false, unlocked: false };
        expect(deriveAuthState(status)).toBe("create");
    });

    it('returns "locked" when initialized=true, unlocked=false', () => {
        const status: VaultStatusResponse = { initialized: true, unlocked: false };
        expect(deriveAuthState(status)).toBe("locked");
    });

    it('returns "unlocked" when initialized=true, unlocked=true', () => {
        const status: VaultStatusResponse = { initialized: true, unlocked: true };
        expect(deriveAuthState(status)).toBe("unlocked");
    });
});

describe("useAuth initial seeding", () => {
    beforeEach(() => {
        mockGetVaultStatus.mockReset();
    });

    it("seeds state=create when initialStatus has initialized=false", () => {
        const { result } = renderHook(() =>
            useAuth({ initialized: false, unlocked: false })
        );
        expect(result.current.state).toBe("create");
    });

    it("seeds state=locked when initialStatus has initialized=true, unlocked=false", () => {
        const { result } = renderHook(() =>
            useAuth({ initialized: true, unlocked: false })
        );
        expect(result.current.state).toBe("locked");
    });

    it("seeds state=unlocked when initialStatus has initialized=true, unlocked=true", () => {
        const { result } = renderHook(() =>
            useAuth({ initialized: true, unlocked: true })
        );
        expect(result.current.state).toBe("unlocked");
    });

    it("does not call checkStatus on mount when initialStatus is provided", () => {
        renderHook(() => useAuth({ initialized: false, unlocked: false }));
        expect(mockGetVaultStatus).not.toHaveBeenCalled();
    });

    it("starts in loading state when no initialStatus provided, then checkStatus resolves", async () => {
        mockGetVaultStatus.mockResolvedValue({ initialized: true, unlocked: false });

        const { result } = renderHook(() => useAuth());

        expect(result.current.state).toBe("loading");

        await act(async () => {
            await result.current.checkStatus();
        });

        expect(result.current.state).toBe("locked");
    });

    it("retry behavior remains intact when checkStatus fails", async () => {
        const ApiError = await import("@/api/client").then((m) => m.ApiError);
        mockGetVaultStatus.mockRejectedValue(new ApiError(0, "Network error"));

        const { result } = renderHook(() => useAuth());

        expect(result.current.state).toBe("loading");

        await act(async () => {
            mockGetVaultStatus.mockResolvedValue({ initialized: false, unlocked: false });
            await result.current.checkStatus();
        });

        expect(result.current.state).toBe("create");
    });
});

