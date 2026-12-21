import { api, API_BASE_URL } from "@/api/client";

export interface Profile {
    username: string;
    avatar: string | null;
}

export function getAvatarUrl(avatar: string | null | undefined): string | null {
    if (!avatar) return null;
    if (/^https?:\/\//.test(avatar)) return avatar;
    return `${API_BASE_URL}/api/v1/profile/avatar`;
}

export async function getProfile(): Promise<Profile> {
    return await api.get<Profile>("/api/v1/profile");
}

export async function updateUsername(username: string): Promise<Profile> {
    return await api.put<Profile>("/api/v1/profile", { username });
}

export async function uploadAvatar(file: File): Promise<void> {
    const form = new FormData();
    form.append("file", file, file.name);
    await api.postForm("/api/v1/profile/avatar", form);
}

export async function removeAvatar(): Promise<void> {
    await api.delete("/api/v1/profile/avatar");
}
