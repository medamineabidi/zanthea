import { useState, useCallback, useRef, useEffect } from "react";
import {
  getVaultStatus,
  createVault,
  pollVaultCreationStatus,
  unlockVault,
  lockVault,
  type VaultStatusResponse,
} from "@/api/vault";
import { normalizeError } from "@/lib/appError";

export type VaultAuthState = "loading" | "create" | "locked" | "unlocked";

const CHECK_STATUS_MAX_RETRIES = 30;
const CHECK_STATUS_RETRY_INTERVAL_MS = 500;

export function deriveAuthState(status: VaultStatusResponse): VaultAuthState {
    if (status.unlocked) return "unlocked";
    if (status.initialized) return "locked";
    return "create";
}

export function useAuth(initialStatus?: VaultStatusResponse) {
  const [state, setState] = useState<VaultAuthState>(
    initialStatus ? deriveAuthState(initialStatus) : "loading"
  );
  const [error, setError] = useState<string | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  const checkStatus = useCallback(async () => {
    if (cancelledRef.current) return;
    try {
      const data = await getVaultStatus();
      if (cancelledRef.current) return;
      setState(deriveAuthState(data));
    } catch (err) {
      if (cancelledRef.current) return;
      retryCountRef.current += 1;
      if (retryCountRef.current <= CHECK_STATUS_MAX_RETRIES) {
        setError(`Unable to reach the backend. Retrying… (${retryCountRef.current}/${CHECK_STATUS_MAX_RETRIES})`);
        setState("loading");
        retryTimerRef.current = window.setTimeout(checkStatus, CHECK_STATUS_RETRY_INTERVAL_MS);
      } else {
        const norm = normalizeError(err, { operation: "status check" });
        setError(`${norm.userMessage} ${norm.userAction ?? ""}`.trim());
        setState("loading");
      }
    }
  }, []);

   const unlock = async (password: string) => {
     setError(null);
     try {
       await unlockVault(password);
       setState("unlocked");
       return true;
     } catch (err) {
       const norm = normalizeError(err, { operation: "unlock" });
       setError(norm.userMessage);
       return false;
     }
   };

  const create = async (username: string, password: string) => {
    setError(null);
    if (cancelledRef.current) return false;
    try {
      const jobId = await createVault(username, password);
      if (cancelledRef.current) return false;

      const maxPolls = 120;
      const pollIntervalMs = 1000;

      for (let i = 0; i < maxPolls; i++) {
        if (cancelledRef.current) return false;
        await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
        if (cancelledRef.current) return false;
        const status = await pollVaultCreationStatus(jobId);
        if (cancelledRef.current) return false;
        if (status.status === "ready") {
          setState("unlocked");
          return true;
        }
        if (status.status === "failed") {
          const errMsg = status.error || "Workspace creation failed";
          setError(errMsg);
          return false;
        }
      }

      if (cancelledRef.current) return false;
      setError("Workspace creation timed out. Please check if the workspace was created and try unlocking.");
      return false;
    } catch (err) {
      if (cancelledRef.current) return false;
      const norm = normalizeError(err, { operation: "workspace creation" });
      setError(norm.userMessage);
      return false;
    }
  };

  const logout = async () => {
    try {
      await lockVault();
    } catch {
      // ignore lock errors on logout
    }
    setState("locked");
  };

  return {
    state,
    error,
    setError,
    unlock,
    create,
    logout,
    checkStatus,
  };
}
