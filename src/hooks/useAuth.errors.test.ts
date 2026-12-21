import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/api/client";

const mockGetVaultStatus = vi.fn();
const mockCreateVault = vi.fn();
const mockPollVaultCreationStatus = vi.fn();
const mockUnlockVault = vi.fn();
const mockLockVault = vi.fn();

vi.mock("@/api/vault", () => ({
    getVaultStatus: (...args: unknown[]) => mockGetVaultStatus(...args),
    createVault: (...args: unknown[]) => mockCreateVault(...args),
    pollVaultCreationStatus: (...args: unknown[]) => mockPollVaultCreationStatus(...args),
    unlockVault: (...args: unknown[]) => mockUnlockVault(...args),
    lockVault: (...args: unknown[]) => mockLockVault(...args),
}));

describe("useAuth error handling", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetVaultStatus.mockReset();
        mockCreateVault.mockReset();
        mockPollVaultCreationStatus.mockReset();
        mockUnlockVault.mockReset();
        mockLockVault.mockReset();
    });

    it("shows backend unavailable message on network error during create", async () => {
        mockCreateVault.mockRejectedValue(new ApiError(0, "Network error"));
        const { result } = renderHook(() => useAuth());

        await act(async () => {
            await result.current.create("testuser", "password123");
        });

        expect(result.current.error).toBe(
            "The application couldn't connect to its local service.",
        );
    });

    it("shows conflict message for 409 during create", async () => {
        mockCreateVault.mockRejectedValue(new ApiError(409, "Conflict", "CONFLICT"));
        const { result } = renderHook(() => useAuth());

        await act(async () => {
            await result.current.create("testuser", "password123");
        });

        expect(result.current.error).toBe("workspace creation already exists.");
    });

    it("shows validation message for 400 during create", async () => {
        mockCreateVault.mockRejectedValue(new ApiError(400, "password_too_short", "VALIDATION"));
        const { result } = renderHook(() => useAuth());

        await act(async () => {
            await result.current.create("testuser", "short");
        });

        expect(result.current.error).toBe(
            "Your password must be at least 8 characters.",
        );
    });

    it("shows server error for HTTP 500 during create", async () => {
        mockCreateVault.mockRejectedValue(new ApiError(500, "Internal error", "INTERNAL_ERROR"));
        const { result } = renderHook(() => useAuth());

        await act(async () => {
            await result.current.create("testuser", "password123");
        });

        expect(result.current.error).toBe("The server encountered an unexpected error.");
    });

    it("shows generic fallback for non-ApiError during create", async () => {
        mockCreateVault.mockRejectedValue(new Error("Unknown failure"));
        const { result } = renderHook(() => useAuth());

        await act(async () => {
            await result.current.create("testuser", "password123");
        });

        expect(result.current.error).toBe("Something went wrong.");
    });

    it("shows unauthorized message for 401 during unlock", async () => {
        mockUnlockVault.mockRejectedValue(new ApiError(401, "invalid_password", "UNAUTHORIZED"));
        const { result } = renderHook(() => useAuth());

        await act(async () => {
            await result.current.unlock("wrongpassword");
        });

        expect(result.current.error).toBe(
            "The password is incorrect.",
        );
    });
});