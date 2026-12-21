import { api } from "./client";

export interface ProviderStatus {
  configured: boolean;
  source: "environment" | "config" | "none";
  mandatory: boolean;
  value?: string | null;
  saved_value?: string | null;
  env_override?: boolean;
  env_var?: string | null;
}

export interface ProviderConfigResponse {
  providers: Record<string, ProviderStatus>;
}

export interface ProviderConfigResponse {
  providers: Record<string, ProviderStatus>;
}

export async function getProviderConfig(): Promise<ProviderConfigResponse> {
  return api.get<ProviderConfigResponse>("/api/v1/config/providers");
}

export async function setProviderConfig(providers: Record<string, string | null>): Promise<void> {
  await api.post("/api/v1/config/providers", { providers });
}
