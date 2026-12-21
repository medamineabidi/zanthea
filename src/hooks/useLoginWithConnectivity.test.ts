import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useLoginWithConnectivity } from "@/hooks/useLoginWithConnectivity";

const mockEnsureOnline = vi.fn();
const mockUnlock = vi.fn();
const mockCreate = vi.fn();
const mockRestore = vi.fn();

vi.mock("@/hooks/useInternetConnectivity", () => ({
    useInternetConnectivity: () => ({
        hasInternet: true,
        isChecking: false,
        ensureOnline: mockEnsureOnline,
        checkConnection: vi.fn(),
    }),
}));

describe("useLoginWithConnectivity", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("unlock checks connectivity before calling onUnlock", async () => {
        mockEnsureOnline.mockResolvedValue(true);
        mockUnlock.mockResolvedValue(true);

        const { result } = renderHook(() =>
            useLoginWithConnectivity({
                onUnlock: mockUnlock,
                onCreate: mockCreate,
                onRestore: mockRestore,
            }),
        );

        let success: boolean | undefined;
        await act(async () => {
            success = await result.current.handlers.onUnlock("password123");
        });

        expect(mockEnsureOnline).toHaveBeenCalledTimes(1);
        expect(mockUnlock).toHaveBeenCalledWith("password123");
        expect(success).toBe(true);
    });

    it("unlock does not call onUnlock when offline", async () => {
        mockEnsureOnline.mockResolvedValue(false);

        const { result } = renderHook(() =>
            useLoginWithConnectivity({
                onUnlock: mockUnlock,
                onCreate: mockCreate,
            }),
        );

        let success: boolean | undefined;
        await act(async () => {
            success = await result.current.handlers.onUnlock("password123");
        });

        expect(mockEnsureOnline).toHaveBeenCalledTimes(1);
        expect(mockUnlock).not.toHaveBeenCalled();
        expect(success).toBe(false);
    });

    it("create passes through without connectivity check", async () => {
        mockCreate.mockResolvedValue(true);

        const { result } = renderHook(() =>
            useLoginWithConnectivity({
                onUnlock: mockUnlock,
                onCreate: mockCreate,
            }),
        );

        let success: boolean | undefined;
        await act(async () => {
            success = await result.current.handlers.onCreate("user", "pass1234");
        });

        expect(mockEnsureOnline).not.toHaveBeenCalled();
        expect(mockCreate).toHaveBeenCalledWith("user", "pass1234");
        expect(success).toBe(true);
    });

    it("passes through onRestore", () => {
        const { result } = renderHook(() =>
            useLoginWithConnectivity({
                onUnlock: mockUnlock,
                onCreate: mockCreate,
                onRestore: mockRestore,
            }),
        );

        expect(result.current.handlers.onRestore).toBe(mockRestore);
    });

    it("exposes connectivity state", () => {
        const { result } = renderHook(() =>
            useLoginWithConnectivity({
                onUnlock: mockUnlock,
                onCreate: mockCreate,
            }),
        );

        expect(result.current.connectivity).toBeDefined();
        expect(result.current.connectivity.isChecking).toBe(false);
        expect(typeof result.current.connectivity.ensureOnline).toBe("function");
    });
});