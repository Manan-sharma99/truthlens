import type { ReferenceSource } from "./types";

export const MAX_CLAIM_CHARS = 8000;
export const MAX_SOURCES_COUNT = 6;
export const MAX_TOTAL_SOURCE_CHARS = 100000;

export type PureValidationResult =
  | { ok: true; claimInput: string; sources: ReferenceSource[] }
  | {
      ok: false;
      error: string;
      code: "INVALID_INPUT" | "PAYLOAD_TOO_LARGE";
      status: 400;
    };

/**
 * Validates and normalizes verification inputs without truncating oversized sources.
 */
export function validateVerifyInputsPure(
  claimInputRaw: unknown,
  sourcesRaw: unknown
): PureValidationResult {
  const claimInput =
    typeof claimInputRaw === "string" ? claimInputRaw.trim() : "";
  const sources = Array.isArray(sourcesRaw) ? sourcesRaw : [];

  if (!claimInput) {
    return {
      ok: false,
      error: "Please enter a claim or statement to verify.",
      code: "INVALID_INPUT",
      status: 400,
    };
  }

  if (claimInput.length > MAX_CLAIM_CHARS) {
    return {
      ok: false,
      error: `Claim input exceeds maximum length of ${MAX_CLAIM_CHARS} characters.`,
      code: "PAYLOAD_TOO_LARGE",
      status: 400,
    };
  }

  const validSources = sources.filter(
    (s): s is Partial<ReferenceSource> & { content: string } =>
      Boolean(s) &&
      typeof (s as { content?: unknown }).content === "string" &&
      (s as { content: string }).content.trim().length > 0
  );

  if (validSources.length === 0) {
    return {
      ok: false,
      error: "Please provide at least one non-empty reference source.",
      code: "INVALID_INPUT",
      status: 400,
    };
  }

  if (validSources.length > MAX_SOURCES_COUNT) {
    return {
      ok: false,
      error: `At most ${MAX_SOURCES_COUNT} reference sources are allowed per request.`,
      code: "PAYLOAD_TOO_LARGE",
      status: 400,
    };
  }

  const totalSourceChars = validSources.reduce(
    (sum, s) => sum + s.content.trim().length,
    0
  );
  if (totalSourceChars > MAX_TOTAL_SOURCE_CHARS) {
    return {
      ok: false,
      error: `Combined reference text exceeds ${MAX_TOTAL_SOURCE_CHARS} characters.`,
      code: "PAYLOAD_TOO_LARGE",
      status: 400,
    };
  }

  const normalizedSources: ReferenceSource[] = validSources.map((s, idx) => ({
    id: s.id?.trim() || `S${idx + 1}`,
    title: s.title?.trim() || `Source ${idx + 1}`,
    type: s.type || "text",
    content: s.content.trim(),
    charCount: s.content.trim().length,
  }));

  return { ok: true, claimInput, sources: normalizedSources };
}
