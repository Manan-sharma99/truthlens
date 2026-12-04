import { NextResponse } from "next/server";
import {
  ExecutionTimeoutError,
  LlmParseError,
  MissingApiKeyError,
  RateLimitError,
  SchemaValidationError,
  ServiceUnavailableError,
} from "./llm";
import {
  MAX_CLAIM_CHARS,
  MAX_SOURCES_COUNT,
  MAX_TOTAL_SOURCE_CHARS,
  validateVerifyInputsPure,
} from "./input-validation";
import { checkRateLimit, getClientIp } from "./rate-limit";
import { isReadOnlyProduction } from "./runtime";
import type { ReferenceSource } from "./types";

export { MAX_CLAIM_CHARS, MAX_SOURCES_COUNT, MAX_TOTAL_SOURCE_CHARS };

export function enforceVerifyRateLimit(req: Request): NextResponse | null {
  if (!isReadOnlyProduction()) return null;
  const ip = getClientIp(req);
  const limit = checkRateLimit(`verify:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded for live verification. Please retry in ${limit.retryAfterSec}s.`,
        code: "RATE_LIMITED",
        retryAfterSec: limit.retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }
  return null;
}

export function validateAndNormalizeVerifyInputs(
  claimInputRaw: unknown,
  sourcesRaw: unknown
):
  | { ok: true; claimInput: string; sources: ReferenceSource[] }
  | { ok: false; response: NextResponse } {
  const res = validateVerifyInputsPure(claimInputRaw, sourcesRaw);
  if (!res.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: res.error, code: res.code },
        { status: res.status }
      ),
    };
  }
  return res;
}

export function mapVerifyErrorToJsonResponse(
  err: unknown,
  fallbackMessage = "Verification request failed."
): NextResponse {
  if (err instanceof MissingApiKeyError) {
    return NextResponse.json(
      { error: err.message, code: "MISSING_API_KEY" },
      { status: 503 }
    );
  }
  if (err instanceof RateLimitError) {
    return NextResponse.json(
      {
        error: err.message,
        code: "GEMINI_RATE_LIMIT",
        retryAfterSec: err.retryAfterSec,
      },
      {
        status: 429,
        headers: err.retryAfterSec
          ? { "Retry-After": String(err.retryAfterSec) }
          : undefined,
      }
    );
  }
  if (err instanceof ServiceUnavailableError) {
    return NextResponse.json(
      { error: err.message, code: "GEMINI_UNAVAILABLE" },
      { status: 503 }
    );
  }
  if (err instanceof ExecutionTimeoutError) {
    return NextResponse.json(
      { error: err.message, code: "EXECUTION_TIMEOUT" },
      { status: 504 }
    );
  }
  if (err instanceof SchemaValidationError) {
    return NextResponse.json(
      {
        error: err.message,
        code: "SCHEMA_VALIDATION_ERROR",
        stageId: err.stageId,
        rawText: err.rawText,
      },
      { status: 502 }
    );
  }
  if (err instanceof LlmParseError) {
    return NextResponse.json(
      { error: err.message, code: "LLM_PARSE_ERROR", rawText: err.rawText },
      { status: 502 }
    );
  }
  if (err instanceof SyntaxError) {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }
  return NextResponse.json(
    {
      error: err instanceof Error ? err.message : fallbackMessage,
      code: "INTERNAL_ERROR",
    },
    { status: 500 }
  );
}
