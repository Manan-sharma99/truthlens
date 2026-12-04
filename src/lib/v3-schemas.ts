import { Type, type Schema } from "@google/genai";
import { SchemaValidationError } from "./llm.ts";
import type {
  Stage1Response,
  Stage2Response,
  Stage3Response,
  Stage4BlindResponse,
  Stage4bAdjudicationResponse,
} from "./pipeline.ts";
import type { Verdict } from "./types.ts";

const VALID_VERDICTS: Verdict[] = [
  "Supported",
  "Contradicted",
  "Insufficient Evidence",
  "Conflicting Evidence",
];

function parseValidVerdictStrict(val: unknown): Verdict | null {
  if (typeof val !== "string") return null;
  const match = VALID_VERDICTS.find(
    (v) => v.toLowerCase() === val.trim().toLowerCase()
  );
  return match ?? null;
}

const CITATION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    sourceId: { type: Type.STRING },
    quote: { type: Type.STRING },
  },
  required: ["sourceId", "quote"],
};

export const V3_RESPONSE_SCHEMAS: Record<
  "stage1" | "stage2" | "stage3" | "stage4" | "stage4b" | "stage5",
  Schema
> = {
  stage1: {
    type: Type.OBJECT,
    properties: {
      claims: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            claimId: { type: Type.STRING },
            claimText: { type: Type.STRING },
            originalSpan: { type: Type.STRING },
            inputForm: { type: Type.STRING },
            claimType: { type: Type.STRING },
          },
          required: ["claimId", "claimText"],
        },
      },
      unresolvedClaimEntities: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            entityRef: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ["entityRef", "reason"],
        },
      },
      nonFactualNotes: { type: Type.STRING, nullable: true },
    },
    required: ["claims"],
  },
  stage2: {
    type: Type.OBJECT,
    properties: {
      evidenceMap: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            claimId: { type: Type.STRING },
            evidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sourceId: { type: Type.STRING },
                  quote: { type: Type.STRING },
                  stance: { type: Type.STRING },
                  relevanceNote: { type: Type.STRING },
                },
                required: ["sourceId", "quote", "stance"],
              },
            },
            disconfirmingEvidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sourceId: { type: Type.STRING },
                  quote: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ["sourceId", "quote"],
              },
            },
            contextualLimitations: { type: Type.STRING },
          },
          required: ["claimId", "evidence"],
        },
      },
      identityResolution: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            entityRef: { type: Type.STRING },
            resolution: { type: Type.STRING },
            detail: { type: Type.STRING },
          },
          required: ["entityRef", "resolution"],
        },
      },
    },
    required: ["evidenceMap"],
  },
  stage3: {
    type: Type.OBJECT,
    properties: {
      verifications: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            claimId: { type: Type.STRING },
            claimText: { type: Type.STRING },
            verdict: { type: Type.STRING },
            evidenceMatchesClaimScope: { type: Type.BOOLEAN },
            explanation: { type: Type.STRING },
            citations: { type: Type.ARRAY, items: CITATION_SCHEMA },
            missingInformation: { type: Type.STRING, nullable: true },
            requiredEvidence: { type: Type.STRING, nullable: true },
          },
          required: ["claimId", "verdict", "explanation", "citations"],
        },
      },
    },
    required: ["verifications"],
  },
  stage4: {
    type: Type.OBJECT,
    properties: {
      independentVerifications: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            claimId: { type: Type.STRING },
            verdict: { type: Type.STRING },
            evidenceMatchesClaimScope: { type: Type.BOOLEAN },
            explanation: { type: Type.STRING },
            citations: { type: Type.ARRAY, items: CITATION_SCHEMA },
            unresolvedIdentities: { type: Type.STRING, nullable: true },
            missingInformation: { type: Type.STRING, nullable: true },
            requiredEvidence: { type: Type.STRING, nullable: true },
          },
          required: ["claimId", "verdict", "explanation", "citations"],
        },
      },
    },
    required: ["independentVerifications"],
  },
  stage4b: {
    type: Type.OBJECT,
    properties: {
      adjudications: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            claimId: { type: Type.STRING },
            finalVerdict: { type: Type.STRING },
            finalExplanation: { type: Type.STRING },
            evidenceSupportsVerdict: { type: Type.BOOLEAN },
            alignmentNote: { type: Type.STRING },
            finalCitations: { type: Type.ARRAY, items: CITATION_SCHEMA },
          },
          required: [
            "claimId",
            "finalVerdict",
            "finalExplanation",
            "evidenceSupportsVerdict",
            "finalCitations",
          ],
        },
      },
    },
    required: ["adjudications"],
  },
  stage5: {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING },
      methodologyNote: { type: Type.STRING },
    },
    required: ["summary", "methodologyNote"],
  },
};

export function validateAndNormalizeStage1(
  raw: unknown,
  stageId: string,
  rawText: string
): Stage1Response {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new SchemaValidationError(
      stageId,
      "Expected JSON object with 'claims' array.",
      rawText
    );
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.claims)) {
    throw new SchemaValidationError(
      stageId,
      "Missing required 'claims' array.",
      rawText
    );
  }
  for (const c of obj.claims) {
    if (!c || typeof c !== "object" || typeof (c as { claimText?: unknown }).claimText !== "string" || !(c as { claimText: string }).claimText.trim()) {
      throw new SchemaValidationError(
        stageId,
        "Each extracted claim must be an object with non-empty 'claimText'.",
        rawText
      );
    }
  }
  return obj as Stage1Response;
}

export function validateAndNormalizeStage2(
  raw: unknown,
  stageId: string,
  rawText: string
): Stage2Response {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new SchemaValidationError(
      stageId,
      "Expected JSON object with 'evidenceMap' array.",
      rawText
    );
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.evidenceMap)) {
    throw new SchemaValidationError(
      stageId,
      "Missing required 'evidenceMap' array.",
      rawText
    );
  }
  return {
    evidenceMap: obj.evidenceMap as Stage2Response["evidenceMap"],
    identityResolution: Array.isArray(obj.identityResolution)
      ? (obj.identityResolution as Stage2Response["identityResolution"])
      : [],
  };
}

export function validateAndNormalizeStage3(
  raw: unknown,
  stageId: string,
  rawText: string,
  expectedClaimCount: number
): Stage3Response {
  // Safe normalization of bare array wrapper if items are valid verification objects
  const normalizedList = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? (raw as Record<string, unknown>).verifications
      : undefined;

  if (!Array.isArray(normalizedList)) {
    throw new SchemaValidationError(
      stageId,
      "Expected 'verifications' array in Stage 3 output.",
      rawText
    );
  }
  if (expectedClaimCount > 0 && normalizedList.length === 0) {
    throw new SchemaValidationError(
      stageId,
      "Stage 3 returned empty verifications for non-empty claims.",
      rawText
    );
  }
  for (const item of normalizedList) {
    if (!item || typeof item !== "object") {
      throw new SchemaValidationError(
        stageId,
        "Stage 3 verification entry is not an object.",
        rawText
      );
    }
    const v = parseValidVerdictStrict((item as { verdict?: unknown }).verdict);
    if (!v) {
      throw new SchemaValidationError(
        stageId,
        `Invalid or missing Stage 3 verdict: ${JSON.stringify((item as { verdict?: unknown }).verdict)}.`,
        rawText
      );
    }
  }
  return { verifications: normalizedList as Stage3Response["verifications"] };
}

export function validateAndNormalizeStage4(
  raw: unknown,
  stageId: string,
  rawText: string,
  expectedClaimCount: number
): Stage4BlindResponse {
  // Safe normalization for equivalent valid JSON wrapper shapes (bare array or 'verifications')
  let normalizedList: unknown;
  if (Array.isArray(raw)) {
    normalizedList = raw;
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    normalizedList = obj.independentVerifications ?? obj.verifications;
  }

  if (!Array.isArray(normalizedList)) {
    throw new SchemaValidationError(
      stageId,
      "Expected 'independentVerifications' array (or equivalent array of verification objects) in Stage 4 output.",
      rawText
    );
  }
  if (expectedClaimCount > 0 && normalizedList.length === 0) {
    throw new SchemaValidationError(
      stageId,
      "Stage 4 returned empty verification list for non-empty claims.",
      rawText
    );
  }

  for (const item of normalizedList) {
    if (!item || typeof item !== "object") {
      throw new SchemaValidationError(
        stageId,
        "Stage 4 verification entry is not an object.",
        rawText
      );
    }
    const v = parseValidVerdictStrict((item as { verdict?: unknown }).verdict);
    if (!v) {
      throw new SchemaValidationError(
        stageId,
        `Invalid or missing Stage 4 verdict: ${JSON.stringify((item as { verdict?: unknown }).verdict)}.`,
        rawText
      );
    }
  }

  return {
    independentVerifications:
      normalizedList as Stage4BlindResponse["independentVerifications"],
  };
}

export function validateAndNormalizeStage4b(
  raw: unknown,
  stageId: string,
  rawText: string
): Stage4bAdjudicationResponse {
  const normalizedList = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? (raw as Record<string, unknown>).adjudications
      : undefined;

  if (!Array.isArray(normalizedList) || normalizedList.length === 0) {
    throw new SchemaValidationError(
      stageId,
      "Expected non-empty 'adjudications' array in Stage 4b output.",
      rawText
    );
  }
  for (const item of normalizedList) {
    if (!item || typeof item !== "object") {
      throw new SchemaValidationError(
        stageId,
        "Stage 4b adjudication entry is not an object.",
        rawText
      );
    }
    const v = parseValidVerdictStrict(
      (item as { finalVerdict?: unknown }).finalVerdict
    );
    if (!v) {
      throw new SchemaValidationError(
        stageId,
        `Invalid or missing Stage 4b finalVerdict: ${JSON.stringify((item as { finalVerdict?: unknown }).finalVerdict)}.`,
        rawText
      );
    }
  }
  return {
    adjudications:
      normalizedList as Stage4bAdjudicationResponse["adjudications"],
  };
}

export function validateAndNormalizeStage5(
  raw: unknown,
  stageId: string,
  rawText: string
): { summary: string; methodologyNote?: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new SchemaValidationError(
      stageId,
      "Expected JSON object with 'summary' string in Stage 5 output.",
      rawText
    );
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.summary !== "string" || !obj.summary.trim()) {
    throw new SchemaValidationError(
      stageId,
      "Missing or empty 'summary' string in Stage 5 output.",
      rawText
    );
  }
  return {
    summary: obj.summary,
    methodologyNote:
      typeof obj.methodologyNote === "string" ? obj.methodologyNote : undefined,
  };
}
