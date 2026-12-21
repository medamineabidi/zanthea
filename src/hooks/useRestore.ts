import { useState } from "react";
import { flushSync } from "react-dom";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { performRestore } from "@/api/vault";
import { normalizeError } from "@/lib/appError";

export interface UseRestoreResult {
    isRestoring: boolean;
    selectBackupFile: () => Promise<string | null>;
    doRestore: (filePath: string, password: string) => Promise<void>;
    reloadWebview: () => Promise<void>;
}

export function useRestore(
    onNotification?: (n: { type: "success" | "error" | "info" | "loading"; message: string } | null) => void,
    _onRestoreSuccess?: () => void,
): UseRestoreResult {
    const [isRestoring, setIsRestoring] = useState(false);

    const selectBackupFile = async (): Promise<string | null> => {
        try {
            const { openFile } = await import("@/lib/saveFile");
            const result = await openFile({
                title: "Select backup file",
                filters: [{ name: "Zanthea Backup", extensions: ["zbk"] }],
            });

            if (result.status === "cancelled") {
                return null;
            }

            return result.path;
        } catch (err: unknown) {
            const norm = normalizeError(err, { operation: "select backup file" });
            onNotification?.({ type: "error", message: norm.userMessage });
            return null;
        }
    };

    const reloadWebview = async () => {
        if (!isTauri()) {
            onNotification?.({
                type: "info",
                message: "Restore complete. Please restart Zanthea to load your restored profile.",
            });
            return;
        }

        try {
            console.log("[reload] calling reload_webview");
            await invoke("reload_webview");
        } catch (e) {
            console.error("[reload] ERROR:", e);
            onNotification?.({
                type: "info",
                message: "Restore complete. Please restart Zanthea to load your restored profile.",
            });
        }
    };

    const doRestore = async (filePath: string, password: string) => {
        if (!filePath || !password) {
            return;
        }

        setIsRestoring(true);
        flushSync(() => {
            onNotification?.({ type: "loading", message: "Loading backup…" });
        });
        try {
            await performRestore(filePath, password);
            onNotification?.({
                type: "success",
                message: "Restore complete. Reloading…",
            });
            await reloadWebview();
        } catch (err: unknown) {
            const norm = normalizeError(err, { operation: "restore backup" });
            onNotification?.({ type: "error", message: norm.userMessage });
        } finally {
            setIsRestoring(false);
        }
    };

    return {
        isRestoring,
        selectBackupFile,
        doRestore,
        reloadWebview,
    };
}
