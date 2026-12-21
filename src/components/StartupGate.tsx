import { useEffect, useState, useRef } from "react";
import { api } from "@/api/client";
import { getAuthToken } from "@/lib/authToken";
import { normalizeError } from "@/lib/appError";
import { StartupLoadingScreen } from "@/components/StartupLoadingScreen";
import { AuthInitProvider } from "@/context/AuthInitContext";
import { checkInternetConnectivity } from "@/lib/connectivity";
import type { VaultStatusResponse } from "@/api/vault";

const HEALTH_POLL_INTERVAL_MS = 150;
const VAULT_STATUS_MAX_RETRIES = 30;
const VAULT_STATUS_RETRY_INTERVAL_MS = 250;
const HEALTH_MAX_RETRIES = 30;

export async function checkBackendHealth(): Promise<boolean> {
    try {
        const data = await api.get<{ status: string }>("/api/v1/health");
        return data.status === "ok";
    } catch (err) {
        return false;
    }
}

export async function fetchInitialVaultStatus(): Promise<VaultStatusResponse> {
    const data = await api.get<VaultStatusResponse>("/api/v1/vault/status");
    return data;
}

export function StartupGate({ children }: { children: React.ReactNode }) {
    const [ready, setReady] = useState(false);
    const [initialAuthStatus, setInitialAuthStatus] = useState<VaultStatusResponse | null>(null);
    const [healthError, setHealthError] = useState<string | null>(null);
    const healthPollRef = useRef<number | null>(null);
    const healthCancelledRef = useRef(false);

    useEffect(() => {
        healthCancelledRef.current = false;
        let attempt = 0;

        const check = async () => {
            const internetOk = await checkInternetConnectivity();
            if (healthCancelledRef.current) return;
            if (!internetOk) {
                setHealthError("Internet connection required. Please connect and retry.");
                return;
            }
            const ok = await checkBackendHealth();
            if (healthCancelledRef.current) return;
            if (ok) {
                setReady(true);
                setHealthError(null);
                if (healthPollRef.current !== null) {
                    clearInterval(healthPollRef.current);
                    healthPollRef.current = null;
                }
            } else {
                attempt += 1;
                if (attempt <= HEALTH_MAX_RETRIES) {
                    setHealthError(
                        `Unable to reach the backend. Retrying... (${attempt}/${HEALTH_MAX_RETRIES})`,
                    );
                } else {
                    setHealthError(
                        "Unable to reach the backend. " +
                        "This may be because another application is using port 3000, " +
                        "or the backend service is not running. " +
                        "Please close any conflicting application or process and restart Zanthea.",
                    );
                }
            }
        };

        check();

        healthPollRef.current = window.setInterval(() => {
            check();
        }, HEALTH_POLL_INTERVAL_MS);

        return () => {
            healthCancelledRef.current = true;
            if (healthPollRef.current !== null) {
                clearInterval(healthPollRef.current);
                healthPollRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!ready) return;

        let cancelled = false;
        let attempt = 0;
        let timer: number | null = null;

        const fetchStatus = async () => {
            await getAuthToken();
            try {
                const result = await fetchInitialVaultStatus();
                if (!cancelled) {
                    setInitialAuthStatus(result);
                }
            } catch (err) {
                if (cancelled) return;
                attempt += 1;
                if (attempt <= VAULT_STATUS_MAX_RETRIES) {
                    setHealthError(`Unable to reach the backend. Retrying... (${attempt}/${VAULT_STATUS_MAX_RETRIES})`);
                    timer = window.setTimeout(fetchStatus, VAULT_STATUS_RETRY_INTERVAL_MS);
                } else {
                    const norm = normalizeError(err, { operation: "vault status" });
                    setHealthError(`${norm.userMessage} ${norm.userAction ?? ""}`.trim());
                }
            }
        };

        fetchStatus();

        return () => {
            cancelled = true;
            if (timer !== null) {
                clearTimeout(timer);
                timer = null;
            }
        };
    }, [ready]);

    if (!ready || !initialAuthStatus) {
        return <StartupLoadingScreen error={healthError} />;
    }

    return (
        <AuthInitProvider initialAuthStatus={initialAuthStatus}>
            {children}
        </AuthInitProvider>
    );
}
