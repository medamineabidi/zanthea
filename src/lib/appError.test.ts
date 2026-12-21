import { describe, it, expect } from "vitest";
import { ApiError } from "@/api/client";
import { normalizeError, isBackendUnavailable, isRetryableError, toUserMessage, toDiagnostic } from "@/lib/appError";

describe("normalizeError", () => {
    describe("network errors (ApiError status 0)", () => {
        it("classifies connection refused as backend_unavailable", () => {
            const err = normalizeError(new ApiError(0, "ECONNREFUSED"));
            expect(err.category).toBe("backend_unavailable");
            expect(err.retryable).toBe(true);
            expect(err.userMessage).toContain("couldn't connect");
            expect(err.userAction).toContain("ensure");
        });

        it("classifies fetch failure as backend_unavailable", () => {
            const err = normalizeError(new ApiError(0, "Failed to fetch"));
            expect(err.category).toBe("backend_unavailable");
        });

        it("does not claim port conflict on generic network error", () => {
            const err = normalizeError(new ApiError(0, "Network error"));
            expect(err.userMessage).not.toContain("port 3000");
            expect(err.userMessage).toContain("local service");
        });

        it("classifies timeout as timeout category", () => {
            const err = normalizeError(new ApiError(0, "timeout", null));
            expect(err.category).toBe("timeout");
            expect(err.userMessage).toContain("too long");
        });

        it("classifies AbortError with 'timed out' message as timeout", () => {
            const abort = new Error("The user timed out the request");
            abort.name = "AbortError";
            const err = normalizeError(abort);
            expect(err.category).toBe("timeout");
            expect(err.userMessage).toContain("too long");
        });
    });

    describe("HTTP status codes", () => {
        it("classifies 401 as unauthorized", () => {
            const err = normalizeError(new ApiError(401, "invalid_password"));
            expect(err.category).toBe("unauthorized");
            expect(err.userMessage).toContain("incorrect");
            expect(err.retryable).toBe(false);
        });

        it("classifies 403 as forbidden", () => {
            const err = normalizeError(new ApiError(403, "Forbidden"));
            expect(err.category).toBe("forbidden");
            expect(err.retryable).toBe(false);
        });

        it("classifies 404 as not_found", () => {
            const err = normalizeError(new ApiError(404, "asset_not_found", "NOT_FOUND"));
            expect(err.category).toBe("not_found");
            expect(err.retryable).toBe(false);
        });

        it("classifies 409 as conflict", () => {
            const err = normalizeError(new ApiError(409, "profile_already_exists"));
            expect(err.category).toBe("conflict");
        });

        it("classifies 400 as validation", () => {
            const err = normalizeError(new ApiError(400, "password_too_short"));
            expect(err.category).toBe("validation");
        });

        it("classifies 429 as rate_limited", () => {
            const err = normalizeError(new ApiError(429, "Too many requests"));
            expect(err.category).toBe("rate_limited");
            expect(err.retryable).toBe(true);
        });

        it("classifies 500 as backend_error", () => {
            const err = normalizeError(new ApiError(500, "Internal server error"));
            expect(err.category).toBe("backend_error");
            expect(err.retryable).toBe(true);
        });

        it("classifies 503 as backend_error", () => {
            const err = normalizeError(new ApiError(503, "Service Unavailable"));
            expect(err.category).toBe("backend_error");
            expect(err.retryable).toBe(true);
        });

        it("classifies unknown status as unknown with retryable=true", () => {
            const err = normalizeError(new ApiError(418, "I'm a teapot"));
            expect(err.category).toBe("unknown");
            expect(err.retryable).toBe(true);
        });
    });

    describe("market data codes", () => {
        it("classifies PROVIDER_QUOTA_EXHAUSTED as rate_limited", () => {
            const err = normalizeError(
                new ApiError(429, "quota exhausted", "PROVIDER_QUOTA_EXHAUSTED"),
            );
            expect(err.category).toBe("rate_limited");
            expect(err.userMessage).toContain("daily API limit");
        });

        it("classifies PROVIDER_RATE_LIMITED as rate_limited", () => {
            const err = normalizeError(
                new ApiError(429, "rate limited", "PROVIDER_RATE_LIMITED"),
            );
            expect(err.category).toBe("rate_limited");
            expect(err.userMessage).toContain("Too many");
        });

        it("classifies MARKET_DATA_UNAVAILABLE as market_data", () => {
            const err = normalizeError(
                new ApiError(503, "no data", "MARKET_DATA_UNAVAILABLE"),
            );
            expect(err.category).toBe("market_data");
            expect(err.userMessage).toContain("temporarily unavailable");
        });
    });

    describe("non-ApiError errors", () => {
        it("classifies plain Error as unknown with retryable=true", () => {
            const err = normalizeError(new Error("Something broke"));
            expect(err.category).toBe("unknown");
            expect(err.userMessage).toBe("Something went wrong.");
            expect(err.retryable).toBe(true);
        });

        it("classifies string error as unknown", () => {
            const err = normalizeError("string error");
            expect(err.category).toBe("unknown");
        });

        it("classifies null/undefined as unknown", () => {
            const err = normalizeError(null);
            expect(err.category).toBe("unknown");
            expect(err.userMessage).toBe("Something went wrong.");
        });

        it("includes diagnostic info", () => {
            const err = normalizeError(new Error("Something broke"));
            expect(err.diagnostic).toBe("Something broke");
        });
    });

    describe("operation context", () => {
        it("uses operation in not_found message when provided", () => {
            const err = normalizeError(new ApiError(404, "asset_not_found", "NOT_FOUND"), { operation: "asset details" });
            expect(err.userMessage).toContain("could not be found");
        });
    });
});

describe("isBackendUnavailable", () => {
    it("returns true for status 0 ApiError", () => {
        expect(isBackendUnavailable(new ApiError(0, "ECONNREFUSED"))).toBe(true);
    });

    it("returns false for HTTP 500", () => {
        expect(isBackendUnavailable(new ApiError(500, "server error"))).toBe(false);
    });

    it("returns false for plain Error", () => {
        expect(isBackendUnavailable(new Error("bad"))).toBe(false);
    });
});

describe("isRetryableError", () => {
    it("returns true for network errors", () => {
        expect(isRetryableError(new ApiError(0, "ECONNREFUSED"))).toBe(true);
    });

    it("returns false for validation errors", () => {
        expect(isRetryableError(new ApiError(400, "bad request"))).toBe(false);
    });

    it("returns true for 500 errors", () => {
        expect(isRetryableError(new ApiError(500, "internal"))).toBe(true);
    });
});

describe("toUserMessage", () => {
    it("returns normalized user message for ApiError", () => {
        const msg = toUserMessage(new ApiError(401, "invalid_password"));
        expect(msg).toContain("incorrect");
    });

    it("returns fallback for non-normalizable error", () => {
        const msg = toUserMessage(null, "Custom fallback");
        expect(msg).toBe("Custom fallback");
    });

    it("returns default fallback when no fallback provided", () => {
        const msg = toUserMessage(undefined);
        expect(msg).toBe("Something went wrong.");
    });
});

describe("toDiagnostic", () => {
    it("returns the original error message for diagnostics", () => {
        const diag = toDiagnostic(new ApiError(500, "Internal error: table missing"));
        expect(diag).toBe("Internal error: table missing");
    });

    it("returns the error message for plain Error", () => {
        const diag = toDiagnostic(new Error("stack trace details"));
        expect(diag).toBe("stack trace details");
    });
});
