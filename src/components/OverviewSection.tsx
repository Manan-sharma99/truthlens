"use client";

import type { EvalRunResult, VerificationRun } from "@/lib/types";
import { VerdictBadge } from "./VerdictBadge";

interface OverviewSectionProps {
  verificationRuns: VerificationRun[];
  sessionRunIds: Set<string>;
  evalRuns: EvalRunResult[];
  apiConfigured: boolean | null;
  modelName: string;
  readOnlyProduction: boolean;
  onClearSession: () => void;
  onNavigate: (tab: "verify" | "workflow" | "evaluation") => void;
}

export function OverviewSection({
  verificationRuns,
  sessionRunIds,
  evalRuns,
  apiConfigured,
  modelName,
  readOnlyProduction,
  onClearSession,
  onNavigate,
}: OverviewSectionProps) {
  const totalRuns = verificationRuns.length;
  const sessionCount = verificationRuns.filter((r) =>
    sessionRunIds.has(r.runId)
  ).length;
  const totalCitations = verificationRuns.reduce(
    (s, r) => s + r.metrics.totalCitations,
    0
  );
  const verifiedCitations = verificationRuns.reduce(
    (s, r) => s + r.metrics.verifiedCitations,
    0
  );
  const citationValidityPct =
    totalCitations === 0
      ? "—"
      : `${Math.round((verifiedCitations / totalCitations) * 100)}%`;

  return (
    <div className="space-y-10">
      {/* Editorial Hero */}
      <section className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E5E2DC] pb-8">
        <div className="max-w-3xl space-y-3">
          <div className="text-xs font-semibold uppercase tracking-widest text-indigo-700">
            Prompt Engineering Project · Faculty Viva &amp; Live Workbench
          </div>
          <h2 className="text-3xl font-semibold tracking-tight text-[#111827] sm:text-4xl">
            TruthLens: Evidence-Grounded Claim Verification
          </h2>
          <p className="text-base leading-relaxed text-[#4B5563]">
            TruthLens checks whether claims are actually supported by trusted documents you supply—without internet search or guessing from LLM memory. It compares zero-shot prompting (<strong className="text-[#111827]">V1</strong>), structured few-shot prompting (<strong className="text-[#111827]">V2</strong>), and a multi-stage verification pipeline (<strong className="text-[#111827]">V3 / V3 r3</strong>) backed by deterministic code validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {sessionCount > 0 && (
            <button
              type="button"
              onClick={onClearSession}
              className="rounded-lg border border-[#E5E2DC] bg-white px-3.5 py-2 text-xs font-medium text-[#4B5563] transition hover:border-rose-300 hover:text-rose-700"
            >
              Clear Session ({sessionCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("verify")}
            className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-800"
          >
            Open Verification App →
          </button>
          <button
            type="button"
            onClick={() => onNavigate("workflow")}
            className="rounded-lg border border-[#E5E2DC] bg-white px-4 py-2 text-xs font-medium text-[#111827] transition hover:border-indigo-300 hover:text-indigo-700"
          >
            Explore Prompt Workflow
          </button>
        </div>
      </section>

      {apiConfigured === false && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>API Key Not Configured:</strong> Set{" "}
          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">
            GEMINI_API_KEY
          </code>{" "}
          in environment variables to run live verifications. All recorded academic evaluations and prompt templates remain viewable.
        </div>
      )}

      {/* 1. Problem Statement, Objective, Why Prompt Engineering, Users, I/O */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
          <h3 className="text-sm font-semibold text-[#111827]">
            Problem Statement &amp; Objective
          </h3>
          <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
            Standard LLM chatbots frequently invent plausible quotes, confuse correlation with causation, flatten conflicting sources into binary answers, and conflate similar entities or unnamed titles (e.g., assuming &ldquo;our PM&rdquo; names a specific person).
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
            <strong className="text-[#111827]">Our Objective:</strong> Measure how systematic prompt design + deterministic citation validation enforce strict evidence-only verdicts (<span className="font-medium text-[#111827]">Supported</span>, <span className="font-medium text-[#111827]">Contradicted</span>, <span className="font-medium text-[#111827]">Conflicting Evidence</span>, or <span className="font-medium text-[#111827]">Insufficient Evidence</span>).
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
          <h3 className="text-sm font-semibold text-[#111827]">
            Why Prompt Engineering Instead of Fine-Tuning?
          </h3>
          <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-[#4B5563]">
            <li>
              <strong className="text-[#111827]">Interpretability:</strong> External JSON instructions let students and faculty inspect *why* a failure occurred and trace it to exact rules.
            </li>
            <li>
              <strong className="text-[#111827]">Strict Boundary Enforcement:</strong> Delimiters, role separation, and negative constraints teach restraint without retraining weights.
            </li>
            <li>
              <strong className="text-[#111827]">Controlled Iteration:</strong> Prompt changes (<code className="font-mono text-xs text-indigo-700">r0 → r3</code>) can be A/B tested on frozen benchmarks at zero training cost.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
          <h3 className="text-sm font-semibold text-[#111827]">
            Inputs, Outputs &amp; Target Users
          </h3>
          <dl className="mt-2.5 space-y-2.5 text-sm text-[#4B5563]">
            <div>
              <dt className="font-semibold text-[#111827]">Inputs</dt>
              <dd>A claim, paragraph, or question + up to 6 supplied documents (`.pdf`, `.txt`, or pasted text up to `100,000` chars combined, never silently truncated).</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#111827]">Expected Outputs</dt>
              <dd>Per-claim verdict, plain-language explanation, verbatim-checked quotes, `missingInformation` / `requiredEvidence` when insufficient, qualitative confidence, and stage trace.</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#111827]">Target Users</dt>
              <dd>Students, researchers, journalists, and reviewers auditing statements strictly against provided evidence.</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 2. System Architecture Diagram distinguishing Code vs Prompt Engineering vs Gemini vs Validation */}
      <section className="rounded-xl border border-[#E5E2DC] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#111827]">
              System Architecture &amp; Separation of Concerns
            </h3>
            <p className="mt-1 text-sm text-[#4B5563]">
              How TruthLens cleanly separates deterministic application code from LLM inference and prompt templates.
            </p>
          </div>
          <span className="text-xs text-[#6B7280]">
            Stateless serverless · No database · No web search
          </span>
        </div>

        {/* Visual Flow Diagram */}
        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-5">
          {[
            {
              tag: "App Processing",
              tagStyle: "bg-stone-100 text-stone-700",
              title: "1. Input & Parsing",
              body: "pdf-parse extracts full PDF/TXT text, checks 100k char bounds, scans for prompt injection, and wraps tags (<untrusted_claim>, <reference_source>).",
            },
            {
              tag: "Prompt Engineering",
              tagStyle: "bg-indigo-50 text-indigo-800",
              title: "2. Template Router",
              body: "Loads external JSON prompts (V1, V2, V3 r2, or V3 r3) and injects claim + delimited sources without exposing benchmark labels.",
            },
            {
              tag: "Gemini API",
              tagStyle: "bg-slate-100 text-slate-800",
              title: "3. Model Execution",
              body: "Runs single-pass (V1/V2) or staged /api/verify/v3-step calls (Extract → Evidence → Verify + Blind S4 + Conditional S4b) via @google/genai.",
            },
            {
              tag: "Deterministic Code",
              tagStyle: "bg-emerald-50 text-emerald-800",
              title: "4. Code Validation",
              body: "TypeScript verifies every quoted substring exists verbatim in source text, checks strict JSON schemas, and calculates qualitative confidence.",
            },
            {
              tag: "Report Output",
              tagStyle: "bg-stone-100 text-stone-700",
              title: "5. Report & Storage",
              body: "Renders verdict, explanation, missing-evidence advice, and trace; stores live runs in browser sessionStorage (local dev writes data/runs.json).",
            },
          ].map((node, i) => (
            <div
              key={node.title}
              className="flex flex-col justify-between rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${node.tagStyle}`}
                  >
                    {node.tag}
                  </span>
                  {i < 4 && (
                    <span className="hidden text-xs text-[#9CA3AF] md:inline">
                      →
                    </span>
                  )}
                </div>
                <h4 className="mt-2.5 text-sm font-semibold text-[#111827]">
                  {node.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                  {node.body}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Simple Comparison: What the AI Model Does vs What Application Code Does */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E5E2DC] pt-6 md:grid-cols-2">
          <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              What the AI Model (Gemini) Does
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4B5563]">
              <li>Decomposes natural-language statements and questions into atomic claims (Stage 1).</li>
              <li>Searches supplied sources for supporting, disconfirming, or conflicting passages (Stages 2 &amp; 4).</li>
              <li>Reasons about entity, timeframe, unit, causal, and conflict alignment to propose verdicts &amp; explanations (Stages 3, 4, 4b).</li>
              <li>Summarizes finalized claim records neutrally without claiming unverified source authority (Stage 5).</li>
            </ul>
          </div>

          <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#111827]">
              What Our Application Code (TypeScript) Does
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4B5563]">
              <li>Enforces PDF/TXT text extraction limits (`100k` chars, no silent truncation) and scans/escapes prompt injection delimiters (`src/lib/injection-guard.ts`).</li>
              <li>Routes stages independently so Stage 4 is physically blind to Stage 2 and Stage 3 outputs (`src/lib/pipeline.ts`).</li>
              <li>Triggers Stage 4b deterministically ONLY when Stage 3 and Stage 4 verdicts disagree, and throws HTTP `502` on invalid schemas (`src/lib/v3-schemas.ts`).</li>
              <li>Checks verbatim citation matching (`src/lib/citation-validator.ts`) and caps confidence (`src/lib/confidence.ts`) so off-scope agreement never gets High confidence.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 3. Concise V1 vs V2 vs V3 Comparison + Major Findings */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#111827]">
              V1 vs. V2 vs. V3 at a Glance
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("workflow")}
              className="text-xs font-medium text-indigo-700 hover:underline"
            >
              Full comparison →
            </button>
          </div>
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
              <div className="font-semibold text-[#111827]">V1 — Zero-Shot Baseline (1 API call)</div>
              <p className="mt-1 text-xs text-[#4B5563]">
                Minimal baseline instruction + JSON format. Fast and cheap, but vulnerable to ambiguous descriptors (`dev-06`) and causal errors (`held-06`).
              </p>
            </div>
            <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
              <div className="font-semibold text-[#111827]">V2 r2 — Structured Few-Shot Single-Pass (1 API call)</div>
              <p className="mt-1 text-xs text-[#4B5563]">
                Explicit grounding constraints, delimiter isolation, and 3 generalizable examples. Achieved `7/7` held-out and `7/7` long-context accuracy at ~3x lower tokens than V3.
              </p>
            </div>
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5">
              <div className="font-semibold text-[#111827]">V3 r2 / V3 r3 — Multi-Stage + Blind Verifier (5–6 API calls)</div>
              <p className="mt-1 text-xs text-[#4B5563]">
                Separates claim extraction, evidence analysis, primary scoring, blind Stage 4 verification, and conditional Stage 4b adjudication. `V3 r2` is the frozen benchmark baseline (`6/6` dev); `V3 r3` adds OpenAPI schemas and fixes 10,000w entity conflation (`lc-07`).
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#111827]">
              Key Findings &amp; Project Statistics
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("evaluation")}
              className="text-xs font-medium text-indigo-700 hover:underline"
            >
              See all experiments →
            </button>
          </div>

          <ul className="mt-4 list-disc space-y-2 pl-4 text-xs leading-relaxed text-[#4B5563]">
            <li>
              <strong className="text-[#111827]">Complexity ≠ automatic superiority:</strong> Single-pass `V2 r2` matched `V3 r2` accuracy on held-out and beat `V3 r2` on the 10k-word `lc-07` entity scope test before `V3 r3` was built—using roughly one-third the tokens.
            </li>
            <li>
              <strong className="text-[#111827]">Traceability matters:</strong> Breaking V3 into stages allowed us to locate exact errors (e.g., Stage 2 equating &ldquo;our pm&rdquo; in `dev-06 r1` and citing Geneva for Zurich in `lc-07 r2`).
            </li>
            <li>
              <strong className="text-[#111827]">Temperature 0.0 won over 0.3:</strong> Higher Stage 4 temperature (`0.3`) doubled average latency and introduced duplicate claim splitting (`9` vs `8` claims) without improving accuracy.
            </li>
          </ul>

          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[#E5E2DC] pt-4 text-center">
            <div>
              <div className="text-lg font-semibold tabular-nums text-[#111827]">
                {totalRuns}
              </div>
              <div className="text-[11px] text-[#6B7280]">Recorded Runs ({sessionCount} live)</div>
            </div>
            <div>
              <div className="text-lg font-semibold tabular-nums text-indigo-700">
                {citationValidityPct}
              </div>
              <div className="text-[11px] text-[#6B7280]">Verbatim Citations ({verifiedCitations}/{totalCitations})</div>
            </div>
            <div>
              <div className="text-lg font-semibold tabular-nums text-[#111827]">
                {evalRuns.length}
              </div>
              <div className="text-[11px] text-[#6B7280]">Saved Eval Benchmarks</div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Technology Stack (Actual Codebase) */}
      <section className="rounded-xl border border-[#E5E2DC] bg-white p-6">
        <h3 className="text-base font-semibold text-[#111827]">
          Technology Stack
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E2DC] text-[#6B7280]">
                <th className="pb-2.5 pr-4 font-medium">Layer</th>
                <th className="pb-2.5 pr-4 font-medium">Technology in Codebase</th>
                <th className="pb-2.5 font-medium">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC] text-[#4B5563]">
              <tr>
                <td className="py-2.5 pr-4 font-medium text-[#111827]">Frontend &amp; API</td>
                <td className="py-2.5 pr-4 font-mono text-indigo-700">Next.js 15, React 19, TypeScript 5.8, Tailwind CSS v4</td>
                <td className="py-2.5">App Router workbench UI and serverless API endpoints (`/api/verify`, `/api/verify/v3-step`, `/api/prompts`, `/api/runs`).</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium text-[#111827]">LLM Provider</td>
                <td className="py-2.5 pr-4 font-mono text-indigo-700">@google/genai ({modelName || "gemini-3.5-flash-lite"})</td>
                <td className="py-2.5">Executes JSON verification prompts server-side (`responseSchema` enabled in `V3_r3`, `maxOutputTokens: 4096`).</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium text-[#111827]">Document Extraction</td>
                <td className="py-2.5 pr-4 font-mono text-indigo-700">pdf-parse + UTF-8 text</td>
                <td className="py-2.5">Extracts full text from uploaded PDF/TXT documents (`MAX_TOTAL_SOURCE_CHARS = 100,000`).</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium text-[#111827]">Persistence &amp; Archives</td>
                <td className="py-2.5 pr-4 font-mono text-indigo-700">Read-only JSON + Browser sessionStorage</td>
                <td className="py-2.5">Zero-database Vercel hosting serving `data/public_academic_records.json` &amp; keeping live user sessions in the browser.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium text-[#111827]">Verification &amp; Testing</td>
                <td className="py-2.5 pr-4 font-mono text-indigo-700">node --experimental-strip-types --test</td>
                <td className="py-2.5">Runs 18 offline unit &amp; simulated-fixture tests covering citations, schemas, delimiter guards, and confidence rules.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Responsible AI & Limitations */}
      <section className="rounded-xl border border-[#E5E2DC] bg-[#F3F1EC] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#111827]">
            Responsible AI &amp; System Limitations
          </h3>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
            Human Oversight Required
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 text-xs leading-relaxed text-[#4B5563] md:grid-cols-3">
          <div>
            <strong className="text-[#111827]">No Internet Retrieval &amp; User-Supplied Credibility:</strong>{" "}
            TruthLens verifies exclusively against text you upload (`Unverified User-Supplied Source`). True facts absent from supplied text receive `Insufficient Evidence`.
          </div>
          <div>
            <strong className="text-[#111827]">Citation Validity ≠ Factual Truth:</strong>{" "}
            A verified citation proves the exact quote appears in the source—not that the source itself is accurate. `Factual Truth Confidence` is kept separate from `Verdict Confidence`.
          </div>
          <div>
            <strong className="text-[#111827]">Quotas, Stateless Privacy &amp; Residual Errors:</strong>{" "}
            Uses Gemini Free Tier quotas (`429`/`503` limits), sends text to Google Gemini for inference (avoid uploading sensitive PII), and stores live production traces only in browser `sessionStorage`.
          </div>
        </div>
      </section>

      {/* Expandable Recent Runs List (Progressive Disclosure) */}
      {verificationRuns.length > 0 && (
        <details className="rounded-xl border border-[#E5E2DC] bg-white p-5">
          <summary className="cursor-pointer text-sm font-semibold text-[#111827] hover:text-indigo-700">
            Recent Verification Runs ({verificationRuns.length} saved / {readOnlyProduction ? "read-only archives + session" : "local store"})
          </summary>
          <div className="mt-4 divide-y divide-[#E5E2DC]">
            {verificationRuns.slice(0, 8).map((run) => (
              <div
                key={run.runId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#F3F1EC] px-1.5 py-0.5 font-mono text-[11px] font-medium text-indigo-700">
                      {run.version}
                    </span>
                    <span className="truncate font-medium text-[#111827]">
                      {run.claimInput}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[#6B7280]">
                    {new Date(run.createdAt).toLocaleString()} · {run.claims.length} claim(s) · {run.metrics.totalLatencyMs}ms
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {run.claims.slice(0, 3).map((c) => (
                    <VerdictBadge key={c.claimId} verdict={c.verdict} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
