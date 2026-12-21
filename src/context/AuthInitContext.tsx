import { createContext, useContext, type ReactNode } from "react";
import type { VaultStatusResponse } from "@/api/vault";

export interface AuthInitContextValue {
    initialAuthStatus: VaultStatusResponse;
}

const AuthInitContext = createContext<AuthInitContextValue | undefined>(undefined);

export function AuthInitProvider({
    initialAuthStatus,
    children,
}: {
    initialAuthStatus: VaultStatusResponse;
    children: ReactNode;
}) {
    return (
        <AuthInitContext.Provider value={{ initialAuthStatus }}>
            {children}
        </AuthInitContext.Provider>
    );
}

export function useAuthInit(): AuthInitContextValue {
    const ctx = useContext(AuthInitContext);
    if (!ctx) {
        throw new Error("useAuthInit must be used within an AuthInitProvider");
    }
    return ctx;
}
