import { getAuthTokenSync } from "@/lib/authToken";

export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "").replace("localhost", "127.0.0.1");

export class ApiError extends Error {
  status: number;
  code: string | null;

  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const API_TIMEOUT_MS = 120000;

export function generateIdempotencyKey(): string {
  return crypto.randomUUID();
}

export const api = {
  get: <T>(path: string, options?: RequestInit) => request<T>(path, options),
  getRaw: async (path: string, options?: RequestInit): Promise<Response> => {
    const url = `${API_BASE_URL}${path}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    const externalSignal = options?.signal ?? null;
    let abortHandler: (() => void) | null = null;
    const authToken = getAuthTokenSync();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        abortHandler = () => controller.abort();
        externalSignal.addEventListener("abort", abortHandler, { once: true });
      }
    }
    try {
      const response = await fetch(url, {
        ...options,
        headers: { ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}), ...(options?.headers ?? {}) },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return response;
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    } finally {
      if (externalSignal && abortHandler) {
        externalSignal.removeEventListener("abort", abortHandler);
      }
    }
  },
  post: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  postForm: <T>(path: string, body: FormData) =>
    request<T>(path, {
      method: "POST",
      body,
    }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  postWithIdempotency: <T>(path: string, body: unknown, idempotencyKey: string) =>
    request<T>(path, {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey,
    }),
};

async function request<T>(path: string, options: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  const externalSignal = options.signal ?? null;
  let abortHandler: (() => void) | null = null;
  const isFormData = options.body instanceof FormData;
  const authToken = getAuthTokenSync();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      abortHandler = () => controller.abort();
      externalSignal.addEventListener("abort", abortHandler, { once: true });
    }
  }
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      let message = `HTTP ${response.status}: ${response.statusText}`;
      let code: string | null = null;
      try {
        const body = await response.text();
        try {
          const parsed = JSON.parse(body);
          if (parsed && typeof parsed.message === "string") message = parsed.message;
          if (parsed && typeof parsed.error === "string") {
            if (!(parsed && typeof parsed.message === "string")) message = parsed.error;
            code = parsed.error;
          }
          if (parsed && typeof parsed.code === "string") code = parsed.code;
        } catch {
          if (body) message = body;
        }
      } catch {
        // keep default
      }
      throw new ApiError(response.status, message, code);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    const json = await response.json() as Promise<T>;
    return json;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError(0, `Request timed out after ${API_TIMEOUT_MS}ms`);
    }
    throw new ApiError(0, err instanceof Error ? err.message : "Network error");
  } finally {
    if (externalSignal && abortHandler) {
      externalSignal.removeEventListener("abort", abortHandler);
    }
  }
}