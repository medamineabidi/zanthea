import { api } from "@/api/client";
import { isTauri, invoke } from "@tauri-apps/api/core";

export interface VaultStatusResponse {
    initialized: boolean;
    unlocked: boolean;
}

export interface VaultCreationStatusResponse {
    status: "pending" | "ready" | "failed";
    error?: string;
}

export async function getVaultStatus(): Promise<VaultStatusResponse> {
    const data = await api.get<VaultStatusResponse>("/api/v1/vault/status");
    return data;
  }

export async function createVault(username: string, password: string): Promise<string> {
    const response = await api.post<{ job_id: string }>("/api/v1/vault/create", { username, password });
    return response.job_id;
  }

export async function pollVaultCreationStatus(jobId: string): Promise<VaultCreationStatusResponse> {
    const data = await api.get<VaultCreationStatusResponse>("/api/v1/vault/create/status?job_id=" + encodeURIComponent(jobId));
    return data;
  }

export async function unlockVault(password: string): Promise<void> {
    await api.post("/api/v1/vault/unlock", { password });
}

export async function verifyPassword(password: string): Promise<void> {
    await api.post("/api/v1/vault/verify-password", { password });
}

export async function lockVault(): Promise<void> {
    await api.post("/api/v1/vault/lock", {});
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post("/api/v1/vault/change-password", {
        currentPassword,
        newPassword,
    });
}

export interface BackupInfoResponse {
    supported: boolean;
    format_version: number;
    default_filename: string;
}

export async function getBackupInfo(): Promise<BackupInfoResponse> {
    const data = await api.get<BackupInfoResponse>("/api/v1/backup/info");
    return data;
}

export interface CreateBackupRequest {
    password: string;
}

export interface CreateBackupResponse {
    temp_path: string;
    filename: string;
}

export async function createBackup(password: string): Promise<CreateBackupResponse> {
    const data = await api.post<CreateBackupResponse>("/api/v1/backup/create", { password });
    return data;
}

export async function cleanupBackupTemp(tempPath: string): Promise<void> {
    await api.post("/api/v1/backup/cleanup", { temp_path: tempPath });
}

export interface RestoreBackupRequest {
    backup_path: string;
    password: string;
}

export interface RestoreBackupResponse {
    success: boolean;
}

export async function restoreBackup(backupPath: string, password: string): Promise<RestoreBackupResponse> {
    const data = await api.post<RestoreBackupResponse>("/api/v1/backup/restore", {
        backup_path: backupPath,
        password,
    });
    return data;
}

export async function performRestore(backupPath: string, password: string): Promise<void> {
    if (!isTauri()) {
        throw new Error("perform_restore is only available in the Tauri desktop app");
    }
    await invoke("perform_restore", {
        backupPath: backupPath,
        password,
    });
}