import { useCallback } from "react";
import { useInternetConnectivity } from "@/hooks/useInternetConnectivity";

export interface UseLoginWithConnectivityProps {
    onUnlock: (password: string) => Promise<boolean>;
    onCreate: (username: string, password: string) => Promise<boolean>;
    onRestore?: () => void;
}

export function useLoginWithConnectivity({
    onUnlock,
    onCreate,
    onRestore,
}: UseLoginWithConnectivityProps) {
    const connectivity = useInternetConnectivity();

    const unlockWithConnectivity = useCallback(async (password: string) => {
        const online = await connectivity.ensureOnline();
        if (!online) {
            return false;
        }
        return onUnlock(password);
    }, [onUnlock, connectivity]);

    const createWithConnectivity = useCallback(async (username: string, password: string) => {
        return onCreate(username, password);
    }, [onCreate]);

    return {
        connectivity,
        handlers: {
            onUnlock: unlockWithConnectivity,
            onCreate: createWithConnectivity,
            onRestore,
        },
    };
}
