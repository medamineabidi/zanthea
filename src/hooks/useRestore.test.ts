import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useRestore } from "@/hooks/useRestore";
import { ApiError } from "@/api/client";

const mockOpenFile = vi.fn();
const mockPerformRestore = vi.fn();
const mockInvoke = vi.fn();
const mockIsTauri = vi.fn();

vi.mock("@/lib/saveFile", () => ({
    openFile: (...args: any[]) => mockOpenFile(...args),
}));

vi.mock("@/api/vault", () => ({
    performRestore: (...args: any[]) => mockPerformRestore(...args),
}));

vi.mock("@tauri-apps/api/core", () => ({
    isTauri: () => mockIsTauri(),
    invoke: (...args: any[]) => mockInvoke(...args),
}));

describe("useRestore hook", () => {
    const mockNotify = vi.fn() as unknown as (n: { type: "success" | "error" | "info" | "loading"; message: string } | null) => void;
    const mockOnRestoreSuccess = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        mockOpenFile.mockReset();
        mockPerformRestore.mockReset();
        mockInvoke.mockReset();
        mockIsTauri.mockReset();
        mockIsTauri.mockReturnValue(true);
    });

    it("selectBackupFile returns null on cancel", async () => {
        mockOpenFile.mockResolvedValue({ status: "cancelled" });

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        const path = await result.current.selectBackupFile();
        expect(path).toBeNull();
    });

    it("selectBackupFile returns path on success", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        const path = await result.current.selectBackupFile();
        expect(path).toBe("/fake/backup.zbk");
    });

    it("doRestore calls performRestore with correct args", async () => {
        mockPerformRestore.mockResolvedValue(undefined);
        mockInvoke.mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.doRestore("/fake/backup.zbk", "testpass");
        });

        expect(mockPerformRestore).toHaveBeenCalledWith("/fake/backup.zbk", "testpass");
        expect(mockNotify).toHaveBeenCalledWith({
            type: "success",
            message: "Restore complete. Reloading…",
        });
        expect(mockInvoke).toHaveBeenCalledWith("reload_webview");
    });

    it("doRestore shows error notification on failure", async () => {
        mockPerformRestore.mockRejectedValue(new ApiError(400, "invalid backup password or corrupted backup", "VALIDATION"));

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.doRestore("/fake/backup.zbk", "wrongpass");
        });

        expect(mockPerformRestore).toHaveBeenCalledWith("/fake/backup.zbk", "wrongpass");
        expect(mockNotify).toHaveBeenCalledWith({
            type: "error",
            message: "The backup password is incorrect, or the backup file is corrupted.",
        });
        expect(mockInvoke).not.toHaveBeenCalled();
    });

    it("reloadWebview falls back to notification when invoke fails", async () => {
        mockInvoke.mockRejectedValue(new Error("reload failed"));

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.reloadWebview();
        });

        expect(mockNotify).toHaveBeenCalledWith({
            type: "info",
            message: "Restore complete. Please restart Zanthea to load your restored profile.",
        });
    });

    it("reloadWebview calls invoke directly", async () => {
        mockInvoke.mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.reloadWebview();
        });

        expect(mockInvoke).toHaveBeenCalledWith("reload_webview");
        expect(mockInvoke).toHaveBeenCalledTimes(1);
    });

    it("doRestore completes full restore lifecycle calling reload_webview", async () => {
        mockPerformRestore.mockResolvedValue(undefined);
        mockInvoke.mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.doRestore("/fake/backup.zbk", "testpass");
        });

        expect(mockPerformRestore).toHaveBeenCalledWith("/fake/backup.zbk", "testpass");
        expect(mockInvoke).toHaveBeenCalledWith("reload_webview");
    });

    it("isRestoring is false initially and true during restore", async () => {
        let resolveRestore: () => void = () => {};
        mockPerformRestore.mockImplementation(
            () => new Promise<void>((resolve) => {
                resolveRestore = resolve;
            }),
        );
        mockInvoke.mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        expect(result.current.isRestoring).toBe(false);

        act(() => {
            result.current.doRestore("/fake/backup.zbk", "testpass");
        });

        expect(result.current.isRestoring).toBe(true);

        await act(async () => {
            resolveRestore();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(result.current.isRestoring).toBe(false);
    });

    it("doRestore with empty password does nothing", async () => {
        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.doRestore("", "");
        });

        expect(mockPerformRestore).not.toHaveBeenCalled();
        expect(mockNotify).not.toHaveBeenCalled();
    });

    it("doRestore shows loading notification before calling performRestore", async () => {
        mockPerformRestore.mockResolvedValue(undefined);
        mockInvoke.mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.doRestore("/fake/backup.zbk", "testpass");
        });

        expect(mockNotify).toHaveBeenCalledWith({
            type: "loading",
            message: "Loading backup…",
        });
    });

    it("doRestore shows loading notification synchronously before performRestore resolves", async () => {
        let resolveRestore: () => void = () => {};
        mockPerformRestore.mockImplementation(
            () => new Promise<void>((resolve) => {
                resolveRestore = resolve;
            }),
        );
        mockInvoke.mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        let restorePromise: Promise<void>;
        await act(async () => {
            restorePromise = result.current.doRestore("/fake/backup.zbk", "testpass");
            // Verify loading notification was called synchronously (before flush)
            expect(mockNotify).toHaveBeenCalledWith({
                type: "loading",
                message: "Loading backup…",
            });
            resolveRestore();
            await restorePromise;
        });
    });

    it("doRestore shows error after loading on failure", async () => {
        mockPerformRestore.mockRejectedValue(new ApiError(400, "invalid backup password or corrupted backup", "VALIDATION"));

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.doRestore("/fake/backup.zbk", "wrongpass");
        });

        expect(mockNotify).toHaveBeenCalledWith({
            type: "loading",
            message: "Loading backup…",
        });
        expect(mockNotify).toHaveBeenCalledWith({
            type: "error",
            message: "The backup password is incorrect, or the backup file is corrupted.",
        });
    });

    it("reloadWebview shows info notification when not in Tauri", async () => {
        mockIsTauri.mockReturnValue(false);

        const { result } = renderHook(() =>
            useRestore(mockNotify, mockOnRestoreSuccess),
        );

        await act(async () => {
            await result.current.reloadWebview();
        });

        expect(mockNotify).toHaveBeenCalledWith({
            type: "info",
            message: "Restore complete. Please restart Zanthea to load your restored profile.",
        });
        expect(mockInvoke).not.toHaveBeenCalled();
    });
});

