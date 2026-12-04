"use client";

import type { EvalRunResult, VerificationRun, Verdict } from "@/lib/types";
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
  const historicalCount = totalRuns - sessionCount;

  const allClaims = verificationRuns.flatMap((r) => r.claims);
  const totalClaims = allClaims.length;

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

  const verdictCounts: Record<Verdict, number> = {
    Supported: 0,
    Contradicted: 0,
    "Insufficient Evidence": 0,
    "Conflicting Evidence": 0,
  };
  for (const c of allClaims) {
    verdictCounts[c.verdict] += 1;
  }

  const latestByVersion = (["V1", "V2", "V3"] as const).map((v) => {
    const latestEval = evalRuns.find((e) => e.version === v);
    const versionRuns = verificationRuns.filter((r) => r.version === v);
    return { version: v, latestEval, runCount: versionRuns.length };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#243049] pb-5">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-100">
            Overview
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Verification statistics and prompt performance computed from{" "}
            {readOnlyProduction
              ? "read-only historical academic records and your live browser session."
              : "persisted model runs and live session results."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sessionCount > 0 && (
            <button
              type="button"
              onClick={onClearSession}
              className="rounded-md border border-[#243049] bg-[#131b2e] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
            >
              Clear Live Session ({sessionCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("verify")}
            className="rounded-md bg-teal-600 px-3.5 py-2 text-xs font-medium text-slate-950 transition hover:bg-teal-500"
          >
            New Verification
          </button>
          <button
            type="button"
            onClick={() => onNavigate("evaluation")}
            className="rounded-md border border-[#243049] bg-[#131b2e] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-teal-500/40"
          >
            View Evaluation
          </button>
        </div>
      </div>

      {apiConfigured === false && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200">
          <span className="font-semibold">API Key Not Configured:</span>{" "}
          Configure{" "}
          <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">
            GEMINI_API_KEY
          </code>{" "}
          in environment variables to execute live verifications. Historical
          academic evaluation records remain viewable.
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#243049] bg-[#111827] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Verification Runs
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-100">
            {totalRuns}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {sessionCount} live session · {historicalCount} historical
          </div>
        </div>

        <div className="rounded-lg border border-[#243049] bg-[#111827] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Claims Evaluated
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-100">
            {totalClaims}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Model: {modelName || "Not set"}
          </div>
        </div>

        <div className="rounded-lg border border-[#243049] bg-[#111827] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Verbatim Citation Validity
          </div>
          <div className="mt-2 text-2xl font-semibold text-teal-300">
            {citationValidityPct}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {verifiedCitations} / {totalCitations} quotes verified
          </div>
        </div>

        <div className="rounded-lg border border-[#243049] bg-[#111827] p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Evaluation Runs
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-100">
            {evalRuns.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Historical benchmark records
          </div>
        </div>
      </div>

      {/* Project Overview & Problem Statement */}
      <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-300">
              Undergraduate Prompt Engineering Mini-Project
            </div>
            <h3 className="text-base font-semibold text-slate-100">
              Evidence-Grounded Claim Verification Through Multi-Stage Prompt Engineering
            </h3>
            <p className="text-xs leading-relaxed text-slate-300">
              <strong className="text-slate-100">Problem Statement:</strong>{" "}
              Standard LLM fact-checking frequently suffers from fabricated citations, overconfident verdicts on ambiguous or absent evidence, bias toward a single salient passage in conflicting documents, and conflation of unrelated entities across long texts. TruthLens addresses this by applying systematic prompt engineering strategies exclusively over user-supplied reference material (PDF, TXT, or text) paired with deterministic verbatim quote checking.
            </p>
          </div>
          <div className="rounded border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-[11px] text-teal-200">
            <div><strong>Default Baseline:</strong> V3 (r2 Frozen, Stage 4 temp 0.0)</div>
            <div className="mt-0.5 text-slate-300"><strong>Long-Context Upgrade:</strong> V3 r3 (entity/scope grounding + schemas)</div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3 text-xs">
            <div className="font-semibold text-teal-300">Objectives</div>
            <p className="mt-1 text-slate-400">
              Compare zero-shot (V1), structured few-shot (V2), and multi-stage dual-verifier (V3) prompting with measurable verdict accuracy and 100% citation traceability.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3 text-xs">
            <div className="font-semibold text-teal-300">Inputs</div>
            <p className="mt-1 text-slate-400">
              User claim, statement, or question + up to 6 trusted reference sources (PDF, TXT, or pasted text, up to 100,000 combined chars, zero silent truncation).
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3 text-xs">
            <div className="font-semibold text-teal-300">Outputs</div>
            <p className="mt-1 text-slate-400">
              Per-claim verdicts (Supported, Contradicted, Insufficient, Conflicting), missing-evidence guidance, verified verbatim quotes, stage traces, and JSON/MD reports.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3 text-xs">
            <div className="font-semibold text-teal-300">Target Users</div>
            <p className="mt-1 text-slate-400">
              Researchers, reviewers, journalists, and students auditing AI-generated claims strictly against supplied documents without opaque web lookups.
            </p>
          </div>
        </div>
      </div>

      {/* System Architecture Visual Flow */}
      <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <h3 className="text-sm font-semibold text-slate-200">
          System Architecture &amp; Verification Data Flow
        </h3>
        <p className="mt-0.5 text-xs text-slate-400">
          Stateless serverless architecture: reference text passes cleanly into prompt stages without external databases, RAG indices, or web retrieval.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-5">
          {[
            {
              step: "1. Ingestion & Guard",
              detail: "PDF/TXT parser (pdf-parse) + prompt-injection scanner & <untrusted> delimiter wrapping.",
            },
            {
              step: "2. Prompt Router",
              detail: "Executes V1 (single-pass), V2 (few-shot structured), or staged V3 / V3 r3 across /api/verify.",
            },
            {
              step: "3. Multi-Stage V3",
              detail: "Stage 1 Extract → Stage 2 Evidence → Stage 3 Primary → Blind Stage 4 → Conditional Stage 4b.",
            },
            {
              step: "4. Deterministic Checks",
              detail: "Exact substring citation validator + strict schema validation + confidence & scope capping.",
            },
            {
              step: "5. Trace & Export",
              detail: "Browser sessionStorage state, full stage prompts/raw outputs, Markdown & JSON report downloads.",
            },
          ].map((box, idx) => (
            <div
              key={box.step}
              className="relative rounded border border-[#243049] bg-[#090e1a] p-3 text-xs"
            >
              <div className="flex items-center justify-between font-semibold text-teal-300">
                <span>{box.step}</span>
                {idx < 4 && (
                  <span className="hidden text-slate-500 md:inline">→</span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {box.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Prompt Engineering Techniques + V1/V2/V3 Concise Comparison + Tech Stack */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            Prompting Approaches (V1 vs V2 vs V3) &amp; Techniques
          </h3>
          <div className="mt-3 space-y-2.5 text-xs">
            <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
              <div className="font-semibold text-slate-100">
                V1 — Zero-Shot Single-Pass Baseline
              </div>
              <p className="mt-1 text-slate-400">
                Uses basic zero-shot instruction + JSON output formatting in 1 LLM call. Fast &amp; low-token, but vulnerable to ungrounded assumptions and weak ambiguity handling.
              </p>
            </div>
            <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
              <div className="font-semibold text-slate-100">
                V2 — Structured Constraints + Few-Shot Grounding
              </div>
              <p className="mt-1 text-slate-400">
                Applies role framing, negative constraints, delimiter isolation, ambiguous-identity examples, and explicit missing-evidence rules in 1 structured call. Strong accuracy/cost balance.
              </p>
            </div>
            <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
              <div className="font-semibold text-slate-100">
                V3 / V3 r3 — Decomposed Multi-Stage + Blind Verification
              </div>
              <p className="mt-1 text-slate-400">
                Combines <strong>atomic claim decomposition</strong> (S1), <strong>evidence-first Chain-of-Thought</strong> (S2), <strong>evidence-isolated verification</strong> (S3), <strong>blind independent verification</strong> (S4), and <strong>conditional adjudication</strong> (S4b on disagreements only).
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            {[
              "Zero-Shot (V1)",
              "Few-Shot + Constraints (V2)",
              "Delimiter Isolation (S1, S2, S4)",
              "Task Decomposition (S1)",
              "Blind Dual-Verifier (S3 vs S4)",
              "Conditional Adjudication (S4b)",
              "OpenAPI responseSchema (V3 r3)",
            ].map((tag) => (
              <span
                key={tag}
                className="rounded border border-[#243049] bg-[#090e1a] px-2 py-0.5 text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            Technology Stack &amp; Purpose
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#243049] text-slate-400">
                  <th className="pb-2 font-medium">Component</th>
                  <th className="pb-2 font-medium">Technology</th>
                  <th className="pb-2 font-medium">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b] text-slate-300">
                <tr>
                  <td className="py-2 font-medium text-teal-300">Web App &amp; API</td>
                  <td className="py-2">Next.js 15 + TypeScript</td>
                  <td className="py-2 text-slate-400">App Router UI + serverless API routes (/api/verify, /api/verify/v3-step)</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-teal-300">LLM Inference</td>
                  <td className="py-2">Google GenAI SDK ({modelName || "Gemini"})</td>
                  <td className="py-2 text-slate-400">Structured JSON generation with deterministic temperature 0.0–0.1</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-teal-300">Document Parser</td>
                  <td className="py-2">pdf-parse + UTF-8 text</td>
                  <td className="py-2 text-slate-400">Extracts full text from uploaded PDF/TXT files up to 100k chars</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-teal-300">Persistence</td>
                  <td className="py-2">Read-only JSON + sessionStorage</td>
                  <td className="py-2 text-slate-400">Database-free Vercel hosting with historical benchmark preservation</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-teal-300">Verification Checks</td>
                  <td className="py-2">Custom TS + node --test (18 tests)</td>
                  <td className="py-2 text-slate-400">Verbatim citation matching, strict schema checks &amp; confidence rules</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded border border-[#1e293b] bg-[#090e1a] p-3 text-xs">
            <div className="font-semibold text-teal-300">Key Experimental Takeaways</div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-slate-400">
              <li>
                <strong>Complexity ≠ automatic superiority:</strong> V1/V2 matched or outperformed early V3 until r2/r3 fixed ambiguous-entity and off-scope over-inference, at 3–4× lower token cost.
              </li>
              <li>
                <strong>Temperature 0.0 frozen:</strong> Stage 4 temp 0.3 triggered more Stage 4b runs but yielded slightly lower accuracy on short development tests (78% vs 89% before r2/accumulator audit) while hurting repeatability.
              </li>
              <li>
                <strong>Long documents (up to 10k words):</strong> Full-document V3 (r2) conflated Geneva vs Zurich on 10,038w (`lc-07`); V3_r3 resolved this via scope matching, `responseSchema`, and `evidenceMatchesClaimScope` guards.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Verdict Distribution + Version Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            Verdict Distribution (Session + Historical)
          </h3>
          {totalClaims === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No claims verified yet. Run a verification to populate verdict
              statistics.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {(Object.keys(verdictCounts) as Verdict[]).map((v) => {
                const count = verdictCounts[v];
                const pct = Math.round((count / totalClaims) * 100);
                return (
                  <div key={v} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <VerdictBadge verdict={v} />
                      <span className="text-slate-400">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1e293b]">
                      <div
                        className="h-full bg-teal-400/70"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            Prompt Version Snapshot (Historical Benchmarks)
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#243049] text-slate-400">
                  <th className="pb-2 font-medium">Version</th>
                  <th className="pb-2 font-medium">Runs</th>
                  <th className="pb-2 font-medium">Latest Eval Acc.</th>
                  <th className="pb-2 font-medium">Citation Validity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b]">
                {latestByVersion.map(({ version, latestEval, runCount }) => (
                  <tr key={version} className="text-slate-300">
                    <td className="py-2.5 font-medium text-teal-300">
                      {version}
                    </td>
                    <td className="py-2.5">{runCount}</td>
                    <td className="py-2.5">
                      {latestEval ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>
                            {Math.round(latestEval.verdictAccuracy * 100)}%
                          </span>
                          {latestEval.partial && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                              INCOMPLETE ({latestEval.totalCases})
                            </span>
                          )}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5">
                      {latestEval
                        ? `${Math.round(latestEval.citationValidityRate * 100)}%`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Verification Runs */}
      <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">
            Recent Verification Runs (Live Session Highlighted First)
          </h3>
          <button
            type="button"
            onClick={() => onNavigate("workflow")}
            className="text-xs text-teal-400 hover:text-teal-300"
          >
            Inspect Prompt Stages →
          </button>
        </div>
        {verificationRuns.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No verification history recorded yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#1e293b]">
            {verificationRuns.slice(0, 8).map((run) => {
              const isLive = sessionRunIds.has(run.runId);
              return (
                <div
                  key={run.runId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          isLive
                            ? "bg-teal-500/20 text-teal-300"
                            : "bg-slate-700/40 text-slate-400"
                        }`}
                      >
                        {isLive ? "LIVE SESSION" : "HISTORICAL"}
                      </span>
                      <span className="rounded bg-[#1e293b] px-1.5 py-0.5 font-mono text-[11px] text-teal-300">
                        {run.version}
                      </span>
                      <span className="truncate font-medium text-slate-200">
                        {run.claimInput}
                      </span>
                    </div>
                    <div className="mt-1 text-slate-500">
                      {new Date(run.createdAt).toLocaleString()} ·{" "}
                      {run.claims.length} claim(s) ·{" "}
                      {run.metrics.totalLatencyMs}ms
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {run.claims.slice(0, 3).map((c) => (
                      <VerdictBadge key={c.claimId} verdict={c.verdict} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Responsible AI & System Limitations */}
      <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243049] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              Responsible AI &amp; System Limitations
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Important operational boundaries, safety disclosures, and privacy considerations for faculty review and evaluation.
            </p>
          </div>
          <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
            HUMAN OVERSIGHT REQUIRED
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-teal-300">1. User-Supplied Sources &amp; No Internet Retrieval</div>
            <p className="mt-1 text-slate-400">
              TruthLens verifies claims strictly against uploaded/pasted reference text. It never performs automatic web search or live database queries; true external facts absent from provided documents yield <strong className="text-slate-200">Insufficient Evidence</strong>.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-teal-300">2. Unverified Source Credibility</div>
            <p className="mt-1 text-slate-400">
              Uploaded documents are tagged <code className="text-slate-300">Unverified User-Supplied Source</code>. TruthLens checks internal consistency with those texts, not whether a user-supplied PDF/text is authoritative or truthful.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-teal-300">3. Citation Validity ≠ Factual Correctness</div>
            <p className="mt-1 text-slate-400">
              A 100% verbatim citation means the quoted substring exists inside the source text—not that the claim is objectively true in the real world or that reasoning is infallible. <strong className="text-slate-200">Factual Truth Confidence</strong> is reported separately from Verdict Confidence.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-teal-300">4. Hallucination &amp; Reasoning Risks</div>
            <p className="mt-1 text-slate-400">
              Even with structured prompts, schema validation, and blind dual verification, compact LLMs can still misinterpret subtle negation, over-extrapolate, or enter repetition loops—requiring human review of cited quotes.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-teal-300">5. API Quota, Latency &amp; Availability</div>
            <p className="mt-1 text-slate-400">
              Live verification depends on external Gemini API quotas (free tier ~5 RPM) and serverless execution budgets. Rate limits (<code className="text-slate-300">429</code>) or upstream timeouts (<code className="text-slate-300">503/504</code>) trigger retry backoff and preserve partial comparison results.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-teal-300">6. Stateless Storage &amp; Data Privacy</div>
            <p className="mt-1 text-slate-400">
              Production uses zero external database: live session runs live only in browser <code className="text-slate-300">sessionStorage</code>. Submitted claims and reference texts are transmitted to Google&apos;s Gemini API for inference—users should avoid uploading private PII or confidential secrets.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
