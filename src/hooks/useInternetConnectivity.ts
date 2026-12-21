import { useState, useRef, useCallback } from "react";
import { checkInternetConnectivity } from "@/lib/connectivity";

export interface UseInternetConnectivityResult {
    /** Whether the connectivity modal is currently open. */
    showModal: boolean;
    /** Whether a connectivity check is in progress. */
    isChecking: boolean;
    /**
     * Checks connectivity. If offline, opens the modal and returns false.
     * If online, returns true (modal stays closed).
     */
    ensureOnline: () => Promise<boolean>;
    /** Closes the modal. */
    closeModal: () => void;
    /** Initiates a retry. Returns true if connectivity is restored. */
    retry: () => Promise<boolean>;
}

export function useInternetConnectivity(): UseInternetConnectivityResult {
    const [showModal, setShowModal] = useState(false);
    const [isChecking, setIsChecking] = useState(false);
    const checkInProgressRef = useRef(false);

    const checkAndMaybeOpen = useCallback(async (): Promise<boolean> => {
        if (checkInProgressRef.current) {
            return false;
        }
        checkInProgressRef.current = true;
        setIsChecking(true);
        try {
            const online = await checkInternetConnectivity();
            if (online) {
                setShowModal(false);
                return true;
            }
            setShowModal(true);
            return false;
        } finally {
            setIsChecking(false);
            checkInProgressRef.current = false;
        }
    }, []);

    const retry = useCallback(async (): Promise<boolean> => {
        return checkAndMaybeOpen();
    }, [checkAndMaybeOpen]);

    const closeModal = useCallback(() => setShowModal(false), []);

    return { showModal, isChecking, ensureOnline: checkAndMaybeOpen, closeModal, retry };
}
