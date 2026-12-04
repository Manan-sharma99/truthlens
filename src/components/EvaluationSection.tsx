"use client";

import { useState } from "react";
import { downloadJson } from "@/lib/download";
import { readApiJson } from "@/lib/http";
import type {
  AppValidationResult,
  EvalCase,
  EvalMode,
  EvalRunResult,
  EvalSplit,
  PromptIterationEntry,
  PromptVersion,
} from "@/lib/types";

interface TemperatureExperimentRow {
  evalId: string;
  version: string;
  split: string;
  stage4Temperature: number;
  totalCases: number;
  verdictAccuracyOnExpected: number;
  citationValidityRate: number;
  totalExtractedClaims: number;
  agreedClaims: number;
  disagreedClaims: number;
  stage4bActivations: number;
  stage4bRescues: number;
  duplicateClaimFailures: number;
  avgLatencyMs: number;
  totalTokens: number;
}

interface LongContextSummaryRow {
  version: string;
  caseId: string;
  actualWords: number;
  passed: boolean;
  matchedVerdicts: number;
  expectedClaimsCount: number;
  verifiedCitations: number;
  totalCitations: number;
  disagreementCount: number;
  totalLatencyMs: number;
  totalTokens: number;
  duplicateOrExtra?: number;
}

interface LongContextExperimentsData {
  baselineResults: unknown[];
  r3TargetedComparisons: unknown[];
  r3UnseenResults: unknown[];
  r3DevRegression: unknown[];
}

interface EvaluationSectionProps {
  evalRuns: EvalRunResult[];
  benchmarkCases: EvalCase[];
  appValidationResults: AppValidationResult[];
  promptIterations: PromptIterationEntry[];
  temperatureExperiment: unknown[];
  longContextExperiments?: LongContextExperimentsData;
  readOnlyProduction: boolean;
  onAppValidationCompleted: (results: AppValidationResult[]) => void;
  onEvalCompleted: () => void;
  onInspectRunInWorkflow: (runId: string) => void;
}

function escapeCsv(val: string | number | boolean): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean>>
) {
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) => r.map(escapeCsv).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function EvaluationSection({
  evalRuns,
  benchmarkCases,
  appValidationResults,
  promptIterations,
  temperatureExperiment,
  longContextExperiments,
  readOnlyProduction,
  onAppValidationCompleted,
  onEvalCompleted,
  onInspectRunInWorkflow,
}: EvaluationSectionProps) {
  const [version, setVersion] = useState<PromptVersion | "ALL">("ALL");
  const [evalMode, setEvalMode] = useState<EvalMode | "all">("all");
  const [splitFilter, setSplitFilter] = useState<EvalSplit | "all">("all");
  const [running, setRunning] = useState(false);
  const [runningAppVal, setRunningAppVal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const devCases = benchmarkCases.filter((c) => c.split === "development");
  const heldOutCases = benchmarkCases.filter((c) => c.split === "held_out");
  const tempRows = (temperatureExperiment ?? []) as TemperatureExperimentRow[];

  const lcBaselineRows = (longContextExperiments?.baselineResults ??
    []) as LongContextSummaryRow[];
  const lcBaselineByVersion = (["V1", "V2", "V3"] as const)
    .map((v) => {
      const rows = lcBaselineRows.filter((r) => r.version === v);
      if (rows.length === 0) return null;
      return {
        version: v,
        cases: rows.length,
        passed: rows.filter((r) => r.passed).length,
        matched: rows.reduce((s, r) => s + r.matchedVerdicts, 0),
        expected: rows.reduce((s, r) => s + r.expectedClaimsCount, 0),
        citV: rows.reduce((s, r) => s + r.verifiedCitations, 0),
        citT: rows.reduce((s, r) => s + r.totalCitations, 0),
        disagreements: rows.reduce((s, r) => s + r.disagreementCount, 0),
        avgLatencyMs: Math.round(
          rows.reduce((s, r) => s + r.totalLatencyMs, 0) / rows.length
        ),
        totalTokens: rows.reduce((s, r) => s + r.totalTokens, 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const r3Targeted = (longContextExperiments?.r3TargetedComparisons ?? []) as Array<{
    caseId: string;
    r2: LongContextSummaryRow | null;
    r3: LongContextSummaryRow;
  }>;
  const r3Unseen = (longContextExperiments?.r3UnseenResults ??
    []) as LongContextSummaryRow[];
  const r3Dev = (longContextExperiments?.r3DevRegression ??
    []) as LongContextSummaryRow[];

  async function handleRunEvaluation() {
    if (readOnlyProduction) return;
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, evalMode, splitFilter }),
      });
      await readApiJson<{ evalRuns?: EvalRunResult[] }>(res);
      onEvalCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
      onEvalCompleted();
    } finally {
      setRunning(false);
    }
  }

  async function handleRunAppValidation() {
    setRunningAppVal(true);
    setError(null);
    try {
      const res = await fetch("/api/app-validation", { method: "POST" });
      const data = await readApiJson<{ results?: AppValidationResult[] }>(res);
      if (Array.isArray(data.results)) {
        onAppValidationCompleted(data.results);
      }
      if (!readOnlyProduction) {
        onEvalCompleted();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "App validation failed.");
    } finally {
      setRunningAppVal(false);
    }
  }

  // Pick genuine historical summary runs clearly separated by split
  const keyHistoricalEvals = [
    evalRuns.find((e) => e.evalId.startsWith("a797af15")), // V1 r0 dev 6/6
    evalRuns.find((e) => e.evalId.startsWith("898f7296")), // V2 r1 dev 6/6
    evalRuns.find((e) => e.evalId.startsWith("f3838987")), // V3 r2 dev 6/6
    evalRuns.find((e) => e.evalId.startsWith("68bbc323")), // V1 r0 held_out 7/7
    evalRuns.find((e) => e.evalId.startsWith("f7d19380")), // V2 r2 held_out 7/7
    evalRuns.find((e) => e.evalId.startsWith("3a5d9881")), // V3 r2 held_out 2/7 partial
  ].filter((e): e is EvalRunResult => Boolean(e));

  const fallbackLatest = (["V1", "V2", "V3"] as const)
    .map((v) => evalRuns.find((e) => e.version === v))
    .filter((e): e is EvalRunResult => Boolean(e));

  const displayBaselineEvals =
    keyHistoricalEvals.length > 0 ? keyHistoricalEvals : fallbackLatest;

  const allCaseRows = evalRuns.flatMap((ev) =>
    ev.caseResults.map((cr) => ({
      evalId: ev.evalId,
      version: ev.version,
      model: ev.model,
      evalPartial: Boolean(ev.partial),
      ...cr,
    }))
  );

  const allFailures = evalRuns.flatMap((e) => e.failures);

  function exportTestTableCsv() {
    const headers = [
      "Test ID",
      "Split",
      "Mode",
      "Category",
      "Prompt Version",
      "Model",
      "Exact Input",
      "Reference Material",
      "Expected Output",
      "Actual Output",
      "Pass/Fail",
      "Citation Validity",
      "Confidence Summary",
      "Observed Issue",
      "Latency (ms)",
      "Tokens",
    ];
    const rows = allCaseRows.map((r) => [
      r.caseId,
      r.split,
      r.evalMode,
      r.category,
      r.version,
      r.model,
      r.claimInput,
      r.referenceSummary,
      r.expectedOutput,
      r.actualOutput,
      r.passed ? "PASS" : "FAIL",
      `${Math.round(r.citationValidityRate * 100)}%`,
      r.confidenceSummary,
      r.observedIssue,
      r.latencyMs,
      r.tokens,
    ]);
    downloadCsv("truthlens_test_results.csv", headers, rows);
  }

  function exportIterationLogCsv() {
    const headers = [
      "Iteration ID",
      "Timestamp",
      "Saved Prompt Version",
      "Target Files",
      "Changes Introduced",
      "Reason for Modification",
      "Observed Failure",
      "Representative Model Outputs",
      "Retest Results",
      "Model Config",
      "Execution Time (ms)",
      "Token Usage",
    ];
    const rows = promptIterations.map((it) => [
      it.iterationId,
      it.timestamp,
      it.savedPromptVersion,
      it.targetFiles.join("; "),
      it.changesIntroduced,
      it.reasonForModification,
      it.observedFailure,
      it.representativeModelOutputs,
      it.retestResults,
      it.modelConfig,
      it.executionTimeMs,
      it.tokenUsage,
    ]);
    downloadCsv("truthlens_prompt_iterations.csv", headers, rows);
  }

  return (
    <div className="space-y-8">
      {/* Header + Local Eval Runner (locked cleanly in production) */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E2DC] pb-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#111827]">
            Evaluation &amp; What We Learned
          </h2>
          <p className="mt-1 text-sm text-[#4B5563]">
            Experimental findings across{" "}
            <strong className="text-[#111827]">{devCases.length} development</strong> and{" "}
            <strong className="text-[#111827]">{heldOutCases.length} held-out</strong>{" "}
            benchmark cases (labels <span className="text-amber-800">provisional</span>), plus long-document (`467w`–`10,038w`) and HTTP validation checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnlyProduction ? (
            <>
              <select
                value={splitFilter}
                onChange={(e) =>
                  setSplitFilter(e.target.value as EvalSplit | "all")
                }
                className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
              >
                <option value="all">All Splits ({benchmarkCases.length})</option>
                <option value="development">Dev ({devCases.length})</option>
                <option value="held_out">Held-Out ({heldOutCases.length})</option>
              </select>
              <select
                value={evalMode}
                onChange={(e) => setEvalMode(e.target.value as EvalMode | "all")}
                className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
              >
                <option value="all">All Modes</option>
                <option value="atomic">Atomic</option>
                <option value="end_to_end">End-to-End</option>
              </select>
              <select
                value={version}
                onChange={(e) =>
                  setVersion(e.target.value as PromptVersion | "ALL")
                }
                className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
              >
                <option value="ALL">Compare V1–V3</option>
                <option value="V1">V1</option>
                <option value="V2">V2</option>
                <option value="V3">V3 (r2)</option>
                <option value="V3_r3">V3 r3</option>
              </select>
              <button
                type="button"
                disabled={running}
                onClick={handleRunEvaluation}
                className="rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
              >
                {running ? "Running..." : "Run Evaluation"}
              </button>
            </>
          ) : (
            <span className="rounded-full border border-[#E5E2DC] bg-[#F3F1EC] px-3 py-1 text-xs text-[#4B5563]">
              Production Read-Only Archive (Batch runner locked)
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {/* Testing Environments Banner */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E5E2DC] bg-[#F3F1EC] p-5 text-xs md:grid-cols-3">
        <div>
          <div className="font-semibold text-[#111827]">
            1. Internal Pipeline Testing
          </div>
          <p className="mt-1 text-[#4B5563]">
            Executes prompt chains directly against benchmark datasets (`evaluator.ts` / `pipeline.ts`) using `gemini-3.5-flash-lite` to measure factual verdict accuracy and token cost.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[#111827]">
            2. Local HTTP Endpoint Testing
          </div>
          <p className="mt-1 text-[#4B5563]">
            Verified `.txt` (`83,533` chars / `10,038w`) &amp; `.pdf` (`5,108w`) extraction via `/api/parse-source`, `100,005`-char `400` rejection, `V2` PDF verification, and `V3_r3` Stages `1–3` before daily free-tier `429`.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[#111827]">
            3. Live Vercel Production Verification
          </div>
          <p className="mt-1 text-[#4B5563]">
            Confirmed live `200` on `/`, `/api/health` (`session_only`), `/api/prompts` (`14` templates incl. `v3-stage-4-r3`), `/api/runs`, `/api/app-validation` (`4/4` PASS), and `400 PAYLOAD_TOO_LARGE`.
          </p>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* EXPERIMENT 1: BASELINE PROMPT VERSION COMPARISON                      */}
      {/* ===================================================================== */}
      <section className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5E2DC] pb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Experiment 1 · Internal Pipeline Benchmark
            </div>
            <h3 className="mt-0.5 text-lg font-semibold text-[#111827]">
              Baseline Prompt Version Comparison (`V1`, `V2`, `V3`)
            </h3>
          </div>
          <button
            type="button"
            disabled={evalRuns.length === 0}
            onClick={() =>
              downloadJson("truthlens_evaluation_records.json", {
                evalRuns,
                temperatureExperiment: tempRows,
                promptIterations,
              })
            }
            className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-indigo-300 disabled:opacity-40"
          >
            Export Evaluation JSON
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
          <div>
            <strong className="text-[#111827]">Objective &amp; Setup:</strong>
            <p className="mt-1 leading-relaxed text-[#4B5563]">
              Compare zero-shot (`V1 r0`), structured few-shot (`V2`), and multi-stage (`V3 r2`) prompts on `13` benchmark cases (`6` development + `7` held-out; `gemini-3.5-flash-lite`).
            </p>
          </div>
          <div>
            <strong className="text-[#111827]">Plain-Language Interpretation &amp; Limitations:</strong>
            <p className="mt-1 leading-relaxed text-[#4B5563]">
              <strong>More complex workflows do not automatically win:</strong> `V2 r2` reached 100% (`7/7`) on held-out at ~`1,953ms` avg latency, matching `V3 r2` accuracy at a fraction of the API calls. Limitation: `V3 r2` held-out stopped at `2/7` due to Gemini `429` daily quota, and benchmark labels remain `provisional`.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563]">
                <th className="p-2.5 font-semibold">Eval ID</th>
                <th className="p-2.5 font-semibold">Version</th>
                <th className="p-2.5 font-semibold">Split</th>
                <th className="p-2.5 font-semibold">Cases</th>
                <th className="p-2.5 font-semibold">Expected Acc.</th>
                <th className="p-2.5 font-semibold">Atomic / E2E</th>
                <th className="p-2.5 font-semibold">Citations</th>
                <th className="p-2.5 font-semibold">Avg Latency</th>
                <th className="p-2.5 font-semibold">Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC] text-[#111827]">
              {displayBaselineEvals.map((ev) => {
                const accPct = Math.round(ev.verdictAccuracy * 100);
                return (
                  <tr key={ev.evalId}>
                    <td className="p-2.5 font-mono text-[11px] text-[#6B7280]">
                      {ev.evalId.slice(0, 8)}
                    </td>
                    <td className="p-2.5 font-mono font-semibold text-indigo-700">
                      {ev.version}
                    </td>
                    <td className="p-2.5 text-[#4B5563]">
                      {ev.splitFilter ?? "all"}
                      {ev.partial && (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          INCOMPLETE ({ev.totalCases}/7)
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 tabular-nums">{ev.totalCases}</td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E5E2DC]">
                          <div
                            className="h-full bg-indigo-700"
                            style={{ width: `${accPct}%` }}
                          />
                        </div>
                        <span className="font-semibold tabular-nums">{accPct}%</span>
                      </div>
                    </td>
                    <td className="p-2.5 tabular-nums text-[#4B5563]">
                      {ev.byMode.atomic.totalCases > 0
                        ? `${Math.round(ev.byMode.atomic.verdictAccuracy * 100)}%`
                        : "—"}{" "}
                      /{" "}
                      {ev.byMode.end_to_end.totalCases > 0
                        ? `${Math.round(ev.byMode.end_to_end.verdictAccuracy * 100)}%`
                        : "—"}
                    </td>
                    <td className="p-2.5 tabular-nums text-emerald-800">
                      {Math.round(ev.citationValidityRate * 100)}%
                    </td>
                    <td className="p-2.5 tabular-nums text-[#4B5563]">
                      {ev.avgLatencyMs}ms
                    </td>
                    <td className="p-2.5 tabular-nums text-[#4B5563]">
                      {ev.totalTokens.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* EXPERIMENT 2: CONTROLLED STAGE 4 TEMPERATURE EXPERIMENT               */}
      {/* ===================================================================== */}
      {tempRows.length > 0 && (
        <section className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5E2DC] pb-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Experiment 2 · Controlled Decoding Calibration
              </div>
              <h3 className="mt-0.5 text-lg font-semibold text-[#111827]">
                Stage 4 Blind Verifier Temperature: `0.0` vs. `0.3`
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadJson("truthlens_temperature_experiment.json", tempRows)
              }
              className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-indigo-300"
            >
              Export Temperature JSON
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
            <div>
              <strong className="text-[#111827]">Objective &amp; Setup:</strong>
              <p className="mt-1 leading-relaxed text-[#4B5563]">
                Test whether raising blind Stage 4 temperature from `0.0` (`f3838987`) to `0.3` (`af3a0b45`) helps catch extra disagreements across the identical 6-case `V3 r2` development split (`gemini-3.5-flash-lite`).
              </p>
            </div>
            <div>
              <strong className="text-[#111827]">Plain-Language Interpretation &amp; Decision:</strong>
              <p className="mt-1 leading-relaxed text-[#4B5563]">
                Both runs achieved `100%` (`8/8`) on expected claims, but `0.3` doubled average latency (`19,332ms` vs `9,222ms`), increased tokens (`31,767` vs `30,632`), and caused `1` duplicate claim split (`9` extracted claims vs `8`). Stage 4 `temp = 0.0` was frozen.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563]">
                  <th className="p-2.5 font-semibold">Stage 4 Temp</th>
                  <th className="p-2.5 font-semibold">Expected Acc.</th>
                  <th className="p-2.5 font-semibold">Citations Valid</th>
                  <th className="p-2.5 font-semibold">Extracted Claims (Agreed/Total)</th>
                  <th className="p-2.5 font-semibold">Stage 4b Rescues</th>
                  <th className="p-2.5 font-semibold">Duplicate Claims</th>
                  <th className="p-2.5 font-semibold">Avg Latency</th>
                  <th className="p-2.5 font-semibold">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC] text-[#111827]">
                {tempRows.map((row) => (
                  <tr key={row.evalId}>
                    <td className="p-2.5 font-mono font-semibold text-indigo-700">
                      {row.stage4Temperature.toFixed(1)}
                      {row.stage4Temperature === 0 ? " (Frozen)" : ""}
                    </td>
                    <td className="p-2.5 tabular-nums">
                      {Math.round(row.verdictAccuracyOnExpected * 100)}%
                    </td>
                    <td className="p-2.5 tabular-nums text-emerald-800">
                      {Math.round(row.citationValidityRate * 100)}%
                    </td>
                    <td className="p-2.5 tabular-nums">
                      {row.agreedClaims}/{row.totalExtractedClaims} ({row.disagreedClaims} disagreed)
                    </td>
                    <td className="p-2.5 tabular-nums">
                      {row.stage4bActivations}/{row.totalCases} cases ({row.stage4bRescues} rescued)
                    </td>
                    <td className="p-2.5 tabular-nums">{row.duplicateClaimFailures}</td>
                    <td className="p-2.5 tabular-nums">{row.avgLatencyMs}ms</td>
                    <td className="p-2.5 tabular-nums">{row.totalTokens.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* EXPERIMENT 3: LONG-DOCUMENT & V3_r3 GENERALISATION                    */}
      {/* ===================================================================== */}
      {(lcBaselineByVersion.length > 0 ||
        r3Targeted.length > 0 ||
        r3Unseen.length > 0) && (
        <section className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-5">
          <div className="border-b border-[#E5E2DC] pb-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Experiment 3 · Long-Context (`467w`–`10,038w`) &amp; `V3_r3` Regression
            </div>
            <h3 className="mt-0.5 text-lg font-semibold text-[#111827]">
              Long-Document Verification &amp; Entity-Grounding Generalisation
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
            <div>
              <strong className="text-[#111827]">Objective &amp; Setup:</strong>
              <p className="mt-1 leading-relaxed text-[#4B5563]">
                Test needle placement (beginning/middle/end), conflicting `5,108w` filings, and `10,038w` filings (`lc-01..lc-07`) across `V1`, `V2`, and `V3 r2`, then retest `V3_r3` on targeted regressions (`lc-03`, `lc-06`, `lc-07`), `4` unseen `1,417w`–`2,600w` cases, and all `6` dev cases.
              </p>
            </div>
            <div>
              <strong className="text-[#111827]">Plain-Language Interpretation &amp; Limitations:</strong>
              <p className="mt-1 leading-relaxed text-[#4B5563]">
                `V1` and `V2` passed `7/7` (`10/10` claims), whereas `V3 (r2)` failed `lc-07 C3` (`Zurich office lease` conflated with Geneva) and hit `2` spurious Stage 4b calls from bare-array Stage 4 outputs. `V3_r3` resolved `lc-07` (`3/3` targeted), passed `4/4` unseen generalisation (`8/8` claims), and passed `6/6` dev regression (`held_out` not re-run on `r3`).
              </p>
            </div>
          </div>

          {lcBaselineByVersion.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563]">
                    <th className="p-2.5 font-semibold">Baseline Version (7 LC Cases)</th>
                    <th className="p-2.5 font-semibold">Cases Passed</th>
                    <th className="p-2.5 font-semibold">Claims Matched</th>
                    <th className="p-2.5 font-semibold">Citations Verified</th>
                    <th className="p-2.5 font-semibold">Stage 4b Calls</th>
                    <th className="p-2.5 font-semibold">Avg Latency</th>
                    <th className="p-2.5 font-semibold">Total Tokens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC] text-[#111827]">
                  {lcBaselineByVersion.map((row) => (
                    <tr key={`lc-${row.version}`}>
                      <td className="p-2.5 font-mono font-semibold text-indigo-700">
                        {row.version}
                      </td>
                      <td className="p-2.5 tabular-nums">
                        {row.passed}/{row.cases}
                      </td>
                      <td className="p-2.5 tabular-nums">
                        {row.matched}/{row.expected}
                      </td>
                      <td className="p-2.5 tabular-nums text-emerald-800">
                        {row.citV}/{row.citT}
                      </td>
                      <td className="p-2.5 tabular-nums">{row.disagreements}</td>
                      <td className="p-2.5 tabular-nums">{row.avgLatencyMs}ms</td>
                      <td className="p-2.5 tabular-nums">
                        {row.totalTokens.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
            {r3Targeted.length > 0 && (
              <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4">
                <div className="font-semibold text-[#111827]">
                  V3 r3 Targeted Regression (`lc-03`, `lc-06`, `lc-07`)
                </div>
                <div className="mt-1.5 text-lg font-semibold tabular-nums text-indigo-700">
                  {r3Targeted.filter((c) => c.r3.passed).length}/{r3Targeted.length} PASS
                </div>
                <p className="mt-1 text-[#4B5563]">
                  `lc-07` fixed `1/2 → 2/2` (`Insufficient Evidence` on Zurich); 0 spurious Stage 4b triggers on `lc-03`/`lc-06` (`82,912` total tokens).
                </p>
              </div>
            )}
            {r3Unseen.length > 0 && (
              <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4">
                <div className="font-semibold text-[#111827]">
                  V3 r3 Unseen Generalisation (`1.4k`–`2.6k` words)
                </div>
                <div className="mt-1.5 text-lg font-semibold tabular-nums text-indigo-700">
                  {r3Unseen.filter((r) => r.passed).length}/{r3Unseen.length} PASS (
                  {r3Unseen.reduce((s, r) => s + r.matchedVerdicts, 0)}/
                  {r3Unseen.reduce((s, r) => s + r.expectedClaimsCount, 0)} claims)
                </div>
                <p className="mt-1 text-[#4B5563]">
                  Passed disjoint labs/compounds, Q4-vs-Q1 timeframe mismatch, maritime causal cause, and dual-source facility conflict.
                </p>
              </div>
            )}
            {r3Dev.length > 0 && (
              <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4">
                <div className="font-semibold text-[#111827]">
                  V3 r3 Frozen Dev Regression (6 cases)
                </div>
                <div className="mt-1.5 text-lg font-semibold tabular-nums text-indigo-700">
                  {r3Dev.filter((r) => r.passed).length}/{r3Dev.length} PASS (
                  {r3Dev.reduce((s, r) => s + r.matchedVerdicts, 0)}/
                  {r3Dev.reduce((s, r) => s + r.expectedClaimsCount, 0)} claims)
                </div>
                <p className="mt-1 text-[#4B5563]">
                  `dev-06` retested cleanly after source-side title guard + `maxOutputTokens: 4096`. (`held_out` not re-run on `r3`).
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* EXPERIMENT 4: APPLICATION VALIDATION & FAILURE SYNTHESIS              */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Application Input Validation */}
        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DC] pb-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Experiment 4 · Website &amp; HTTP Guard Tests
              </div>
              <h3 className="mt-0.5 text-base font-semibold text-[#111827]">
                Application Validation Suite (Zero LLM Calls)
              </h3>
            </div>
            <button
              type="button"
              disabled={runningAppVal}
              onClick={handleRunAppValidation}
              className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-indigo-300 disabled:opacity-50"
            >
              {runningAppVal ? "Running..." : "Run Validation Tests"}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#4B5563]">
            Separated from LLM factual metrics: confirms empty claims (`app-01`), empty sources (`app-02`), corrupt PDFs (`app-03a`), and empty TXT files (`app-03b`) return deterministic `HTTP 400` errors cleanly.
          </p>

          {appValidationResults.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E2DC] text-[#6B7280]">
                    <th className="pb-2 pr-2 font-medium">ID</th>
                    <th className="pb-2 pr-2 font-medium">Check</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC] text-[#111827]">
                  {appValidationResults.map((av) => (
                    <tr key={av.testId}>
                      <td className="py-2 pr-2 font-mono">{av.testId}</td>
                      <td className="py-2 pr-2 text-[#4B5563]">{av.category}</td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            av.passed
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-rose-50 text-rose-800"
                          }`}
                        >
                          {av.passed ? "PASS" : "FAIL"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Major Observed Failures & Independent Verifier Limitations */}
        <div className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-4">
          <div className="border-b border-[#E5E2DC] pb-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Experiment 5 · Failure Analysis
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-[#111827]">
              Key Observed Failures &amp; Why Shared Errors Happened
            </h3>
          </div>
          <ul className="space-y-2.5 text-xs leading-relaxed text-[#4B5563]">
            <li>
              <strong className="text-[#111827]">Shared Blind-Verifier Errors (`V3 r1 dev-06` &amp; `V3 r2 lc-07`):</strong>{" "}
              Blind independent verification (Stage 4) is NOT immune to systemic bias: both Stage 3 and Stage 4 independently equated `&ldquo;our pm&rdquo; = Modi` in `r1` and conflated `Geneva = Zurich` in `r2 lc-07`, producing unanimous wrong answers until rules explicitly prohibited both leaps.
            </li>
            <li>
              <strong className="text-[#111827]">Single-Stance Conflict Collapse (`V2 r1 e2e-02`):</strong>{" "}
              Without a multi-source conflict few-shot example, `V2 r1` collapsed Compound Z safety vs sponsor sources into `Contradicted`.
            </li>
            <li>
              <strong className="text-[#111827]">Schema Drift &amp; Repetition Loops:</strong>{" "}
              Free JSON mode caused Stage 4 to emit bare arrays `[...]` in `lc-03`/`lc-06`; OpenAPI schemas eliminated array drift but triggered a 203k-char repetition loop on `dev-06` until capped by `maxOutputTokens: 4096`.
            </li>
          </ul>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* EXPANDABLE RAW TABLES & EXPORTS (PROGRESSIVE DISCLOSURE)              */}
      {/* ===================================================================== */}
      <details className="rounded-xl border border-[#E5E2DC] bg-white p-5">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#111827] hover:text-indigo-700">
            Complete Historical Case Test Table ({allCaseRows.length} Case Rows · Labels Provisional)
          </span>
          <button
            type="button"
            disabled={allCaseRows.length === 0}
            onClick={(e) => {
              e.preventDefault();
              exportTestTableCsv();
            }}
            className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-indigo-300 disabled:opacity-40"
          >
            Export CSV
          </button>
        </summary>

        <div className="mt-4 max-h-96 overflow-auto border-t border-[#E5E2DC] pt-3">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-[#E5E2DC] text-[#6B7280]">
                <th className="pb-2 pr-3 font-medium">ID</th>
                <th className="pb-2 pr-3 font-medium">Split</th>
                <th className="pb-2 pr-3 font-medium">Ver.</th>
                <th className="pb-2 pr-3 font-medium">Expected</th>
                <th className="pb-2 pr-3 font-medium">Actual</th>
                <th className="pb-2 pr-3 font-medium">Status</th>
                <th className="pb-2 font-medium">Trace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC] text-[#4B5563]">
              {allCaseRows.slice(0, 60).map((r, idx) => (
                <tr key={`${r.runId}-${idx}`}>
                  <td className="py-2 pr-3 font-mono text-[#111827]">
                    {r.caseId}
                  </td>
                  <td className="py-2 pr-3">
                    {r.split}
                    {r.evalPartial ? " (partial)" : ""}
                  </td>
                  <td className="py-2 pr-3 font-mono text-indigo-700">
                    {r.version}
                  </td>
                  <td
                    className="max-w-[180px] truncate py-2 pr-3"
                    title={r.expectedOutput}
                  >
                    {r.expectedOutput}
                  </td>
                  <td
                    className="max-w-[200px] truncate py-2 pr-3"
                    title={r.actualOutput}
                  >
                    {r.actualOutput}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        r.passed
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-rose-50 text-rose-800"
                      }`}
                    >
                      {r.passed ? "PASS" : "FAIL"}
                    </span>
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => onInspectRunInWorkflow(r.runId)}
                      className="font-medium text-indigo-700 hover:underline"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="rounded-xl border border-[#E5E2DC] bg-white p-5">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#111827] hover:text-indigo-700">
            Raw Failure Records &amp; Iteration CSV Export ({allFailures.length} logged failures)
          </span>
          <button
            type="button"
            disabled={promptIterations.length === 0}
            onClick={(e) => {
              e.preventDefault();
              exportIterationLogCsv();
            }}
            className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-indigo-300 disabled:opacity-40"
          >
            Export Iterations CSV
          </button>
        </summary>

        <div className="mt-4 space-y-2.5 border-t border-[#E5E2DC] pt-4 text-xs">
          {allFailures.length === 0 ? (
            <p className="text-[#6B7280]">No failures recorded.</p>
          ) : (
            allFailures.slice(0, 25).map((f, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-rose-200 bg-rose-50/40 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-indigo-700">
                      {f.version}
                    </span>
                    <span className="font-semibold text-rose-900">
                      {f.failureType}
                    </span>
                    <span className="font-medium text-[#111827]">
                      {f.caseTitle}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#6B7280]">
                    {f.split} · {f.evalMode}
                  </span>
                </div>
                <div className="mt-1.5 text-[#4B5563]">
                  <strong>Expected:</strong> {f.expected} · <strong>Actual:</strong>{" "}
                  {f.actual}
                </div>
                <p className="mt-1 text-[#4B5563]">{f.details}</p>
              </div>
            ))
          )}
        </div>
      </details>
    </div>
  );
}
