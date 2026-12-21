import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useInternetConnectivity } from "@/hooks/useInternetConnectivity";

const mockCheckInternetConnectivity = vi.fn();

vi.mock("@/lib/connectivity", () => ({
    checkInternetConnectivity: (...args: any[]) => mockCheckInternetConnectivity(...args),
    setConnectivityOnline: vi.fn(),
    getLastConnectivitySignal: vi.fn(() => true),
}));

describe("useInternetConnectivity", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("starts with modal closed and not checking", () => {
        const { result } = renderHook(() => useInternetConnectivity());

        expect(result.current.showModal).toBe(false);
        expect(result.current.isChecking).toBe(false);
    });

    it("ensureOnline returns true and keeps modal closed when connectivity is available", async () => {
        mockCheckInternetConnectivity.mockResolvedValue(true);

        const { result } = renderHook(() => useInternetConnectivity());

        let online: boolean | undefined;
        await act(async () => {
            online = await result.current.ensureOnline();
        });

        expect(online).toBe(true);
        expect(result.current.showModal).toBe(false);
    });

    it("ensureOnline opens modal and returns false when connectivity is unavailable", async () => {
        mockCheckInternetConnectivity.mockResolvedValue(false);

        const { result } = renderHook(() => useInternetConnectivity());

        let online: boolean | undefined;
        await act(async () => {
            online = await result.current.ensureOnline();
        });

        expect(online).toBe(false);
        expect(result.current.showModal).toBe(true);
    });

    it("retry returns true and closes modal on success", async () => {
        mockCheckInternetConnectivity.mockResolvedValueOnce(false);
        mockCheckInternetConnectivity.mockResolvedValueOnce(true);

        const { result } = renderHook(() => useInternetConnectivity());

        await act(async () => {
            await result.current.ensureOnline();
        });
        expect(result.current.showModal).toBe(true);

        let success: boolean | undefined;
        await act(async () => {
            success = await result.current.retry();
        });

        expect(success).toBe(true);
        expect(result.current.showModal).toBe(false);
    });

    it("retry returns false and keeps modal open on failure", async () => {
        mockCheckInternetConnectivity.mockResolvedValue(false);

        const { result } = renderHook(() => useInternetConnectivity());

        await act(async () => {
            await result.current.ensureOnline();
        });
        expect(result.current.showModal).toBe(true);

        let success: boolean | undefined;
        await act(async () => {
            success = await result.current.retry();
        });

        expect(success).toBe(false);
        expect(result.current.showModal).toBe(true);
    });

    it("prevents concurrent checks when retry is called rapidly", async () => {
        let resolveCheck: () => void = () => {};
        mockCheckInternetConnectivity.mockImplementation(
            () => new Promise<void>((resolve) => { resolveCheck = () => { resolve(); }; })
        );

        const { result } = renderHook(() => useInternetConnectivity());

        act(() => {
            result.current.ensureOnline();
        });

        expect(result.current.isChecking).toBe(true);

        let secondResult: boolean | undefined;
        await act(async () => {
            secondResult = await result.current.retry();
        });

        expect(secondResult).toBe(false);
        expect(mockCheckInternetConnectivity).toHaveBeenCalledTimes(1);

        await act(async () => {
            resolveCheck();
        });
    });

    it("closeModal hides the modal", () => {
        const { result } = renderHook(() => useInternetConnectivity());

        act(() => {
            result.current.closeModal();
        });

        expect(result.current.showModal).toBe(false);
    });
});
