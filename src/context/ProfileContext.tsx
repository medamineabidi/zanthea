import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getProfile, updateUsername as apiUpdateUsername, uploadAvatar as apiUploadAvatar, removeAvatar as apiRemoveAvatar, type Profile } from "@/api/profile";
import { api } from "@/api/client";
import { getAuthToken } from "@/lib/authToken";
import { recordActivity } from "@/api/activity";

export interface ProfileContextValue {
    profile: Profile | null;
    avatarUrl: string | null;
    refreshProfile: () => Promise<void>;
    setProfile: (profile: Profile | null) => void;
    updateUsername: (username: string) => Promise<void>;
    uploadAvatar: (file: File) => Promise<void>;
    removeAvatar: () => Promise<void>;
    clearAvatar: () => void;
    isUpdating: boolean;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
    const [profile, setProfile] = useState<Profile | null>(null);
    const [avatarEpoch, setAvatarEpoch] = useState(0);
    const [isUpdating, setIsUpdating] = useState(false);
    const [avatarBlobUrl, setAvatarBlobUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!profile?.avatar) {
            setAvatarBlobUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
            });
            return;
        }

        let cancelled = false;
        (async () => {
            await getAuthToken();
            try {
                const response = await api.getRaw("/api/v1/profile/avatar");
                const blob = await response.blob();
                if (cancelled) return;
                const url = URL.createObjectURL(blob);
                setAvatarBlobUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return url;
                });
            } catch {
                if (!cancelled) {
                    setAvatarBlobUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return null;
                    });
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [profile?.avatar, avatarEpoch]);

    const avatarUrl = avatarBlobUrl;

    const refreshProfile = useCallback(async () => {
        const data = await getProfile();
        setProfile(data);
    }, []);

    const updateUsername = useCallback(async (username: string): Promise<void> => {
        const updated = await apiUpdateUsername(username);
        setProfile(updated);
        try {
          await recordActivity("profile_updated", "profile", null, {});
        } catch {
          // Activity logging is non-critical.
        }
        window.dispatchEvent(new CustomEvent("activity-recorded"));
    }, []);

    const uploadAvatar = useCallback(async (file: File): Promise<void> => {
        setIsUpdating(true);
        try {
            await apiUploadAvatar(file);
            await refreshProfile();
            setAvatarEpoch((e) => e + 1);
            try {
              await recordActivity("avatar_updated", "profile", null, {});
            } catch {
              // Activity logging is non-critical.
            }
            window.dispatchEvent(new CustomEvent("activity-recorded"));
        } finally {
            setIsUpdating(false);
        }
    }, [refreshProfile]);

    const removeAvatar = useCallback(async (): Promise<void> => {
        setIsUpdating(true);
        try {
            await apiRemoveAvatar();
            await refreshProfile();
            setAvatarEpoch((e) => e + 1);
            try {
              await recordActivity("avatar_removed", "profile", null, {});
            } catch {
              // Activity logging is non-critical.
            }
            window.dispatchEvent(new CustomEvent("activity-recorded"));
        } finally {
            setIsUpdating(false);
        }
    }, [refreshProfile]);

    const clearAvatar = useCallback(() => {
        setProfile((p) => (p ? { ...p, avatar: null } : p));
    }, []);

    return (
        <ProfileContext.Provider value={{ profile, avatarUrl, refreshProfile, setProfile, updateUsername, uploadAvatar, removeAvatar, isUpdating, clearAvatar }}>
            {children}
        </ProfileContext.Provider>
    );
}

export function useProfile(): ProfileContextValue {
    const ctx = useContext(ProfileContext);
    if (!ctx) {
        throw new Error("useProfile must be used within a ProfileProvider");
    }
    return ctx;
}
