import { isTauri, invoke } from "@tauri-apps/api/core";

let token: string | null = null;
let promise: Promise<string> | null = null;

export async function getAuthToken(): Promise<string> {
  if (token !== null) return token;
  if (!promise) {
    promise = (async () => {
      if (isTauri()) {
        try {
          token = await invoke<string>("get_api_token");
        } catch {
          token = "";
        }
      } else {
        token = "";
      }
      return token ?? "";
    })();
  }
  return promise;
}

export function getAuthTokenSync(): string | null {
  return token;
}