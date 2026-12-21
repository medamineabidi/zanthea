import { ApiError } from "@/api/client";

export type ErrorCategory =
    | "network"
    | "timeout"
    | "backend_unavailable"
    | "unauthorized"
    | "forbidden"
    | "not_found"
    | "conflict"
    | "validation"
    | "rate_limited"
    | "market_data"
    | "backend_error"
    | "unknown";

export interface NormalizedError {
    category: ErrorCategory;
    userMessage: string;
    userAction?: string;
    retryable: boolean;
    diagnostic: string;
    status?: number;
    code?: string | null;
}

export function normalizeError(error: unknown, context?: { operation?: string }): NormalizedError {
    if (error instanceof ApiError) {
        return normalizeApiError(error, context?.operation);
    }

    if (error instanceof Error) {
        if (error.name === "AbortError") {
            return buildNorm("timeout", "The request took too long to complete.", "Please try again.", true, error.message, 0, null);
        }
        return classifyErrorMessage(error.message, error.name);
    }

    return classifyErrorMessage(
        typeof error === "string" ? error : "An unexpected error occurred.",
        null,
    );
}

function normalizeApiError(err: ApiError, operation?: string): NormalizedError {
    const status = err.status;

    if (status === 0) {
        const msg = err.message.toLowerCase();
        if (msg.includes("timeout") || msg.includes("abort")) {
            return buildNorm(
                "timeout",
                "The request took too long to complete.",
                "Please try again.",
                true,
                err.message,
                status,
                err.code,
            );
        }
        return buildNorm(
            "backend_unavailable",
            "The application couldn't connect to its local service.",
            "Please ensure Zanthea is running, then try again.",
            true,
            err.message,
            status,
            err.code,
        );
    }

    const code = err.code;

    if (code === "PROVIDER_QUOTA_EXHAUSTED") {
        return buildNorm(
            "rate_limited",
            "A market data provider has reached its daily API limit.",
            "Cached data will be used where available. Try again later.",
            true,
            err.message,
            status,
            code,
        );
    }

    if (code === "PROVIDER_RATE_LIMITED") {
        return buildNorm(
            "rate_limited",
            "Too many market-data requests were made recently.",
            "Please try again shortly. Cached data will be used where available.",
            true,
            err.message,
            status,
            code,
        );
    }

    if (code === "MARKET_DATA_UNAVAILABLE") {
        return buildNorm(
            "market_data",
            "Market data is temporarily unavailable.",
            "Try refreshing in a moment.",
            true,
            err.message,
            status,
            code,
        );
    }

    switch (status) {
            case 400:
                return buildNorm(
                    "validation",
                    formatUserMessage(err.message, "validation", operation),
                    err.message.includes("password")
                        ? undefined
                        : "Check your input and try again.",
                    false,
                    err.message,
                    status,
                    code,
                );

        case 401: {
            const specific = formatUserMessage(err.message, "unauthorized", operation);
            return buildNorm(
                "unauthorized",
                specific,
                "Verify your credentials and try again.",
                false,
                err.message,
                status,
                code,
            );
        }

        case 403:
            return buildNorm(
                "forbidden",
                "You don't have permission for this operation.",
                undefined,
                false,
                err.message,
                status,
                code,
            );

        case 404:
            return buildNorm(
                "not_found",
                formatUserMessage(err.message, "not_found", operation),
                "Return to the previous screen or check that the resource exists.",
                false,
                err.message,
                status,
                code,
            );

        case 409:
            return buildNorm(
                "conflict",
                formatUserMessage(err.message, "conflict", operation),
                "No further action is needed if this is expected.",
                false,
                err.message,
                status,
                code,
            );

        case 422:
            return buildNorm(
                "validation",
                formatUserMessage(err.message, "validation", operation),
                "Correct the highlighted issues and try again.",
                false,
                err.message,
                status,
                code,
            );

        case 429:
            return buildNorm(
                "rate_limited",
                "Too many requests. Please slow down and try again.",
                "Wait a moment and try again.",
                true,
                err.message,
                status,
                code,
            );

        case 500:
        case 502:
        case 503:
        case 504:
            return buildNorm(
                "backend_error",
                "The server encountered an unexpected error.",
                "Please try again.",
                true,
                err.message,
                status,
                code,
            );

        default:
            return buildNorm(
                "unknown",
                "Something went wrong.",
                "Please try again.",
                true,
                err.message,
                status,
                code,
            );
    }
}

function classifyErrorMessage(message: string, name: string | null): NormalizedError {
    const lower = message.toLowerCase();

    if (name === "AbortError" || lower.includes("timed out") || lower.includes("timeout")) {
        return buildNorm("timeout", "The request took too long to complete.", "Please try again.", true, message, undefined, null);
    }

    if (lower.includes("failed to fetch") || lower.includes("network") || lower.includes("econnrefused") || lower.includes("enotfound")) {
        return buildNorm(
            "backend_unavailable",
            "The application couldn't connect to its local service.",
            "Please ensure Zanthea is running, then try again.",
            true,
            message,
            undefined,
            null,
        );
    }

    return buildNorm("unknown", "Something went wrong.", "Please try again.", true, message, undefined, name);
}

function formatUserMessage(rawMessage: string, _category: ErrorCategory, operation?: string): string {
    const lower = rawMessage.toLowerCase();
    const normalized = lower.replace(/_/g, " ");

    if (lower.includes("vault_already_exists") || lower.includes("profile_already_exists") || lower.includes("workspace_already_exists") || normalized.includes("vault already exists") || normalized.includes("profile already exists")) {
        return "A workspace already exists. If you need to start over, you can restore from a backup.";
    }

    if (lower.includes("vault_not_initialized") || lower.includes("vault_not_found") || lower.includes("workspace_not_ready") || normalized.includes("vault not found") || normalized.includes("workspace not ready")) {
        return "Your workspace is not ready yet. Please wait and try again.";
    }

    if (lower.includes("invalid_password") || normalized.includes("invalid password")) {
        return "The password is incorrect.";
    }

    if (lower.includes("backup password") || lower.includes("corrupted backup") || lower.includes("decryption failed")) {
        return "The backup password is incorrect, or the backup file is corrupted.";
    }

    if (lower.includes("password_too_short") || normalized.includes("password too short")) {
        return "Your password must be at least 8 characters.";
    }

    if (lower.includes("password_required") || lower.includes("new_password_required") || lower.includes("current_password_required")) {
        return "All required fields must be provided.";
    }

    if (lower.includes("username_required")) {
        return "A username is required.";
    }

    if (lower.includes("not_found")) {
        return operation
            ? `${operation} could not be found.`
            : "The requested resource could not be found.";
    }

    if (lower.includes("already_exists") || lower.includes("conflict") || normalized.includes("already exists")) {
        return operation
            ? `${operation} already exists.`
            : "A conflict occurred with an existing item.";
    }

    if (lower.includes("validation") || lower.includes("invalid") || lower.includes("is required")) {
        return operation
            ? `Invalid input for ${operation.toLowerCase()}. Please check your entries.`
            : "Please check your input.";
    }

    if (lower.includes("backup_path")) {
        return "A backup file path is required.";
    }

    return rawMessage || "An error occurred.";
}

function buildNorm(
    category: ErrorCategory,
    userMessage: string,
    userAction: string | undefined,
    retryable: boolean,
    diagnostic: string,
    status?: number,
    code: string | null = null,
): NormalizedError {
    return {
        category,
        userMessage,
        userAction,
        retryable,
        diagnostic,
        status,
        code,
    };
}

export function isBackendUnavailable(error: unknown): boolean {
    try {
        const norm = normalizeError(error);
        return norm.category === "backend_unavailable";
    } catch {
        return false;
    }
}

export function isRetryableError(error: unknown): boolean {
    return normalizeError(error).retryable;
}

export function toUserMessage(error: unknown, fallback = "Something went wrong."): string {
    if (error == null) return fallback;
    return normalizeError(error).userMessage || fallback;
}

export function toDiagnostic(error: unknown): string {
    return normalizeError(error).diagnostic;
}
