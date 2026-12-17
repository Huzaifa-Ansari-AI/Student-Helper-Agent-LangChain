import type { ApiErrorBody, ApiErrorEnvelope } from "../../types/api";

export const DEFAULT_API_ERROR_MESSAGE =
  "Something went wrong. Please try again.";

const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: "Please check your input and try again.",
  NOT_FOUND: "The requested item was not found.",
  BAD_REQUEST: "The request could not be completed.",
  INTERNAL_ERROR: DEFAULT_API_ERROR_MESSAGE,
  UNEXPECTED_ERROR: DEFAULT_API_ERROR_MESSAGE,
  UNKNOWN_ERROR: DEFAULT_API_ERROR_MESSAGE,
  NETWORK_ERROR: "Unable to reach the server. Please try again.",
  TIMEOUT_ERROR: "The request took too long. Please try again.",
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isApiErrorDetail(value: unknown): value is ApiErrorBody["details"][number] {
  return (
    isObject(value) &&
    typeof value.location === "string" &&
    typeof value.code === "string"
  );
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isObject(value) &&
    typeof value.code === "string" &&
    typeof value.message === "string" &&
    Array.isArray(value.details) &&
    value.details.every(isApiErrorDetail)
  );
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  return isObject(value) && isApiErrorBody(value.error);
}

export function getSafeErrorMessage(
  code: string | null | undefined,
  fallback = DEFAULT_API_ERROR_MESSAGE,
): string {
  if (!code) {
    return fallback;
  }
  return ERROR_MESSAGES[code] ?? DEFAULT_API_ERROR_MESSAGE;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number | null;
  readonly details: ApiErrorBody["details"];
  readonly safeMessage: string;

  constructor(options: {
    code: string;
    message: string;
    status?: number | null;
    details?: ApiErrorBody["details"];
  }) {
    const safeMessage = getSafeErrorMessage(options.code, options.message || DEFAULT_API_ERROR_MESSAGE);
    super(safeMessage);
    this.name = "ApiClientError";
    this.code = options.code;
    this.status = options.status ?? null;
    this.details = options.details ?? [];
    this.safeMessage = safeMessage;
  }
}

export function toApiClientError(
  error: unknown,
  fallback: { code: string; message: string; status?: number | null } = {
    code: "UNKNOWN_ERROR",
    message: DEFAULT_API_ERROR_MESSAGE,
    status: null,
  },
): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (error instanceof DOMException && error.name === "AbortError") {
    return new ApiClientError({
      code: "TIMEOUT_ERROR",
      message: "The request took too long. Please try again.",
      status: null,
    });
  }

  if (error instanceof TypeError) {
    return new ApiClientError({
      code: "NETWORK_ERROR",
      message: "Unable to reach the server. Please try again.",
      status: null,
    });
  }

  if (isObject(error) && typeof error.code === "string" && typeof error.message === "string") {
    return new ApiClientError({
      code: error.code,
      message: error.message,
      status: typeof error.status === "number" ? error.status : fallback.status ?? null,
      details: Array.isArray(error.details) ? (error.details as ApiErrorBody["details"]) : [],
    });
  }

  return new ApiClientError({
    code: fallback.code,
    message: fallback.message,
    status: fallback.status ?? null,
  });
}

export function apiErrorFromEnvelope(
  envelope: ApiErrorEnvelope,
  status: number | null = null,
): ApiClientError {
  return new ApiClientError({
    code: envelope.error.code,
    message: envelope.error.message,
    status,
    details: envelope.error.details,
  });
}
