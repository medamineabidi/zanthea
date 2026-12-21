import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { StartupGate, checkBackendHealth, fetchInitialVaultStatus } from "@/components/StartupGate";

const mockApiGet = vi.fn();
const mockHealthFn = vi.fn();
const mockVaultStatusFn = vi.fn();

vi.mock("@/api/client", () => ({
    api: {
        get: (...args: unknown[]) => mockApiGet(...args),
    },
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

vi.mock("@/lib/connectivity", () => ({
    checkInternetConnectivity: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/components/StartupLoadingScreen", () => ({
    StartupLoadingScreen: ({ error }: { error?: string | null }) => (
        <div data-testid="startup-loading-screen">
            <span>Starting Zanthea</span>
            {error && <span data-testid="startup-error">{error}</span>}
        </div>
    ),
}));

vi.mock("@/context/AuthInitContext", () => ({
    AuthInitProvider: ({ children, initialAuthStatus }: { children: React.ReactNode; initialAuthStatus: unknown }) => (
        <div data-testid="auth-init-provider" data-initial-status={JSON.stringify(initialAuthStatus)}>
            {children}
        </div>
    ),
    useAuthInit: () => ({ initialAuthStatus: { initialized: true, unlocked: false } }),
}));

beforeEach(() => {
    vi.useFakeTimers();
    mockApiGet.mockReset();
    mockHealthFn.mockReset();
    mockVaultStatusFn.mockReset();
});

afterEach(() => {
    vi.useRealTimers();
    cleanup();
});

describe("checkBackendHealth", () => {
    it("returns true when health endpoint returns { status: \"ok\" }", async () => {
        mockApiGet.mockResolvedValue({ status: "ok" });
        expect(await checkBackendHealth()).toBe(true);
    });

    it("returns false when health endpoint returns a different status", async () => {
        mockApiGet.mockResolvedValue({ status: "error" });
        expect(await checkBackendHealth()).toBe(false);
    });

    it("returns false on network error (ApiError status 0)", async () => {
        const ApiError = await import("@/api/client").then((m) => m.ApiError);
        mockApiGet.mockRejectedValue(new ApiError(0, "Network error"));
        expect(await checkBackendHealth()).toBe(false);
    });

    it("returns false on HTTP error (non-zero status)", async () => {
        const ApiError = await import("@/api/client").then((m) => m.ApiError);
        mockApiGet.mockRejectedValue(new ApiError(404, "Not Found", "NOT_FOUND"));
        expect(await checkBackendHealth()).toBe(false);
    });

    it("returns false on HTTP 503 error from a process occupying port 3000", async () => {
        const ApiError = await import("@/api/client").then((m) => m.ApiError);
        mockApiGet.mockRejectedValue(new ApiError(503, "Service Unavailable"));
        expect(await checkBackendHealth()).toBe(false);
    });
});

describe("fetchInitialVaultStatus", () => {
    it("returns the vault status response", async () => {
        mockApiGet.mockResolvedValue({ initialized: true, unlocked: false });
        const result = await fetchInitialVaultStatus();
        expect(result).toEqual({ initialized: true, unlocked: false });
    });
});

describe("StartupGate", () => {
    it("renders StartupLoadingScreen while health is unavailable", async () => {
        const ApiError = await import("@/api/client").then((m) => m.ApiError);
        mockApiGet.mockRejectedValue(new ApiError(0, "ECONNREFUSED"));

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("startup-loading-screen")).toBeInTheDocument();
        expect(screen.queryByTestId("app-children")).not.toBeInTheDocument();
    });

    it("renders StartupLoadingScreen while /vault/status is pending", async () => {
        const vaultStatusPromise = new Promise<{ initialized: boolean; unlocked: boolean }>(() => {});

        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockReturnValueOnce(vaultStatusPromise as never);

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("startup-loading-screen")).toBeInTheDocument();
        expect(screen.queryByTestId("app-children")).not.toBeInTheDocument();
    });

    it("renders children after both health and vault/status succeed", async () => {
        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockResolvedValueOnce({ initialized: true, unlocked: false });

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
            await vi.advanceTimersByTimeAsync(100);
        });

        expect(screen.getByTestId("auth-init-provider")).toBeInTheDocument();
        expect(screen.getByTestId("app-children")).toBeInTheDocument();
    });

    it("fetches /vault/status exactly once during successful startup", async () => {
        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockResolvedValueOnce({ initialized: true, unlocked: false });

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("app-children")).toBeInTheDocument();

        const vaultStatusCalls = mockApiGet.mock.calls.filter(
            (call) => call[0] === "/api/v1/vault/status"
        );
        expect(vaultStatusCalls).toHaveLength(1);
    });

    it("does not mount App children before vault/status resolves", async () => {
        let resolveVaultStatus!: (value: { initialized: boolean; unlocked: boolean }) => void;
        const vaultStatusPromise = new Promise<{ initialized: boolean; unlocked: boolean }>((resolve) => {
            resolveVaultStatus = resolve;
        });

        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockReturnValueOnce(vaultStatusPromise as never);

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.queryByTestId("app-children")).not.toBeInTheDocument();

        await act(async () => {
            resolveVaultStatus({ initialized: true, unlocked: false });
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("app-children")).toBeInTheDocument();
    });

    it("retries /vault/status on failure before giving up", async () => {
        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockRejectedValueOnce(new Error("transient failure"))
            .mockResolvedValueOnce({ initialized: false, unlocked: false });

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("startup-loading-screen")).toBeInTheDocument();

        await act(async () => {
            vi.advanceTimersByTime(500);
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("app-children")).toBeInTheDocument();
    });

    it("remains in loading state on persistent /vault/status failure", async () => {
        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockRejectedValue(new Error("service unavailable"));

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        for (let i = 0; i < 30; i++) {
            await act(async () => {
                vi.advanceTimersByTime(500);
                await vi.advanceTimersByTimeAsync(0);
            });
        }

        expect(screen.getByTestId("startup-loading-screen")).toBeInTheDocument();
        expect(screen.queryByTestId("app-children")).not.toBeInTheDocument();
    });

    it("stops polling after a successful health response", async () => {
        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockResolvedValueOnce({ initialized: true, unlocked: false });

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByTestId("app-children")).toBeInTheDocument();

        const healthCalls = mockApiGet.mock.calls.filter(
            (call) => call[0] === "/api/v1/health"
        );
        const initialCallCount = healthCalls.length;

        vi.advanceTimersByTime(5000);

        const finalHealthCalls = mockApiGet.mock.calls.filter(
            (call) => call[0] === "/api/v1/health"
        );
        expect(finalHealthCalls.length).toBe(initialCallCount);
    });

    it("unmounting cleans up timers", async () => {
        mockApiGet
            .mockResolvedValueOnce({ status: "ok" })
            .mockResolvedValueOnce({ initialized: true, unlocked: false });

        const { unmount } = render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        const callCount = mockApiGet.mock.calls.length;

        unmount();

        vi.advanceTimersByTime(10000);

        expect(mockApiGet.mock.calls.length).toBe(callCount);
    });

    it("shows error message when health check fails persistently (port conflict)", async () => {
        const ApiError = await import("@/api/client").then((m) => m.ApiError);
        mockApiGet.mockRejectedValue(new ApiError(503, "Service Unavailable"));

        render(
            <StartupGate>
                <div data-testid="app-children">App</div>
            </StartupGate>,
        );

        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });

        for (let i = 0; i < 30; i++) {
            await act(async () => {
                vi.advanceTimersByTime(500);
                await vi.advanceTimersByTimeAsync(0);
            });
        }

        const errorElement = screen.getByTestId("startup-error");
        expect(errorElement).toBeInTheDocument();
        expect(errorElement.textContent).toContain("port 3000");
        expect(errorElement.textContent).toContain("restart Zanthea");
        expect(screen.queryByTestId("app-children")).not.toBeInTheDocument();
    });
});
