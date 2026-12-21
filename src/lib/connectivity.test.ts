import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkInternetConnectivity, setConnectivityOnline, getLastConnectivitySignal } from "@/lib/connectivity";

const mockFetch = vi.fn();

beforeEach(() => {
    globalThis.fetch = mockFetch as any;
});

vi.useFakeTimers();

describe("connectivity", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        setConnectivityOnline(true);
    });

    it("returns true when the first endpoint fetch resolves successfully", async () => {
        mockFetch.mockResolvedValue({ ok: true } as Response);

        const result = await checkInternetConnectivity();

        expect(result).toBe(true);
        expect(getLastConnectivitySignal()).toBe(true);
    });

    it("returns true when only the first endpoint fails but a fallback succeeds", async () => {
        mockFetch
            .mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockResolvedValueOnce({ ok: true } as Response);

        const result = await checkInternetConnectivity();

        expect(result).toBe(true);
    });

    it("returns false when all endpoints fail (genuine offline)", async () => {
        mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));

        const result = await checkInternetConnectivity();

        expect(result).toBe(false);
        expect(getLastConnectivitySignal()).toBe(false);
    });

    it("returns false when all endpoints are aborted (timeout)", async () => {
        const abortError = new Error("aborted");
        abortError.name = "AbortError";
        mockFetch.mockRejectedValue(abortError);

        const result = await checkInternetConnectivity();

        expect(result).toBe(false);
        expect(getLastConnectivitySignal()).toBe(false);
    });

    it("uses no-cors mode for privacy preservation", async () => {
        mockFetch.mockResolvedValue({} as Response);

        await checkInternetConnectivity();

        expect(mockFetch).toHaveBeenCalled();
        const calls = mockFetch.mock.calls;
        for (const [, options] of calls) {
            expect(options.mode).toBe("no-cors");
            expect(options.cache).toBe("no-cache");
        }
    });

    it("uses a bounded timeout to avoid hanging", () => {
        mockFetch.mockImplementation(() => new Promise(() => {}));

        const timerSpy = vi.spyOn(globalThis, "setTimeout");

        const promise = checkInternetConnectivity();

        expect(timerSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

        timerSpy.mockRestore();
        promise.catch(() => {});
    });

    it("tries all configured endpoints", async () => {
        mockFetch.mockResolvedValue({} as Response);

        await checkInternetConnectivity();

        const urls = mockFetch.mock.calls.map((call) => call[0]);
        expect(urls).toContain("https://1.1.1.1/cdn-cgi/trace");
        expect(urls).toContain("https://8.8.8.8/generate_204");
        expect(urls).toContain("https://www.google.com/generate_204");
    });

    it("getLastConnectivitySignal reflects the last check result", async () => {
        expect(getLastConnectivitySignal()).toBe(true);

        mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));
        await checkInternetConnectivity();
        expect(getLastConnectivitySignal()).toBe(false);

        mockFetch.mockResolvedValue({} as Response);
        await checkInternetConnectivity();
        expect(getLastConnectivitySignal()).toBe(true);
    });

    it("does not treat a single endpoint failure as a total internet outage", async () => {
        mockFetch.mockRejectedValue(new Error("DNS resolution failed for 1.1.1.1"));

        const result = await checkInternetConnectivity();

        expect(result).toBe(false);
        expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it("returns true if at least one of three endpoints succeeds (parallel race)", async () => {
        mockFetch.mockImplementation((url: string) => {
            if (url.includes("8.8.8.8")) {
                return Promise.reject(new Error("DNS failed"));
            }
            if (url.includes("google")) {
                return Promise.reject(new Error("blocked"));
            }
            return Promise.resolve({ ok: true } as Response);
        });

        const result = await checkInternetConnectivity();

        expect(result).toBe(true);
    });
});
