import { buildApiUrl } from "./config.ts";
import {
  apiErrorFromEnvelope,
  DEFAULT_API_ERROR_MESSAGE,
  isApiErrorEnvelope,
  toApiClientError,
} from "./errors.ts";

export interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  retry?: number;
  headers?: HeadersInit;
}

const DEFAULT_TIMEOUT_MS = 15000;
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timeout);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isRetryableMethod(method: string): boolean {
  return method === "GET";
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return false;
  if (error instanceof TypeError) return true;
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === "number" && RETRYABLE_STATUS_CODES.has(status);
  }
  return false;
}

async function parseJsonSafely(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function normalizeResponseError(payload: unknown, status: number): never {
  if (isApiErrorEnvelope(payload)) {
    throw apiErrorFromEnvelope(payload, status);
  }

  throw toApiClientError(
    { code: status === 404 ? "NOT_FOUND" : status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST", message: DEFAULT_API_ERROR_MESSAGE },
    { code: status === 404 ? "NOT_FOUND" : "UNKNOWN_ERROR", message: DEFAULT_API_ERROR_MESSAGE, status },
  );
}

export async function requestJson<T>(
  path: string,
  options: RequestOptions = {},
  query?: Record<string, string | number | boolean | null | undefined>,
): Promise<T> {
  const method = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = isRetryableMethod(method) ? (options.retry ?? 1) : 0;
  const url = buildApiUrl(path, query);

  let attempt = 0;
  while (true) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Accept: "application/json",
          ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(options.headers ?? {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        const payload = await parseJsonSafely(response);
        if (attempt < maxRetries && RETRYABLE_STATUS_CODES.has(response.status)) {
          attempt += 1;
          await delay(250 * attempt, options.signal);
          continue;
        }
        normalizeResponseError(payload, response.status);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const payload = await parseJsonSafely(response);
      return payload as T;
    } catch (error) {
      const normalized = toApiClientError(error);
      if (attempt < maxRetries && isRetryableError(normalized)) {
        attempt += 1;
        await delay(250 * attempt, options.signal);
        continue;
      }
      throw normalized;
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
    }
  }
}

export async function postForSse(
  path: string,
  body: unknown,
  options: { signal?: AbortSignal; timeoutMs?: number; headers?: HeadersInit } = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 30000;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const response = await fetch(buildApiUrl(path), {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      const payload = await parseJsonSafely(response);
      normalizeResponseError(payload, response.status);
    }
    if (!response.body) {
      throw toApiClientError(
        { code: "INTERNAL_ERROR", message: DEFAULT_API_ERROR_MESSAGE },
        { code: "INTERNAL_ERROR", message: DEFAULT_API_ERROR_MESSAGE, status: response.status },
      );
    }
    return response;
  } catch (error) {
    throw toApiClientError(error);
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", onAbort);
  }
}
