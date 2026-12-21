import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { normalizeError } from "@/lib/appError";

interface ErrorMessageProps {
    error: unknown;
    fallback?: string;
    actionLabel?: string;
    onAction?: () => void;
    className?: string;
    detail?: ReactNode;
}

export function ErrorMessage({ error, fallback = "Something went wrong.", actionLabel, onAction, className, detail }: ErrorMessageProps) {
    const message = error ? normalizeError(error, { operation: "load" }).userMessage : fallback;

    return (
        <div
            className={cn(
                "flex flex-col items-center justify-center gap-2 rounded-lg border border-red-900/30 bg-red-950/20 p-3 text-center",
                className,
            )}
            role="alert"
            aria-live="polite"
        >
            <p className="font-ui text-sm text-red-300">{message}</p>
            {actionLabel && onAction && (
                <button
                    type="button"
                    onClick={onAction}
                    className="font-display text-xs italic text-amber-400 underline decoration-amber-400/50 underline-offset-2 transition hover:text-amber-300"
                >
                    {actionLabel}
                </button>
            )}
            {detail && <div className="mt-1 text-xs text-zinc-600">{detail}</div>}
        </div>
    );
}
