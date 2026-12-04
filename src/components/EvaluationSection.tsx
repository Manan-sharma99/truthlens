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

  const latestPerVersion = (["V1", "V2", "V3"] as const)
    .map((v) => evalRuns.find((e) => e.version === v))
    .filter((e): e is EvalRunResult => Boolean(e));

  const allCaseRows = evalRuns.flatMap((ev) =>
    ev.caseResults.map((cr) => ({
      evalId: ev.evalId,
      version: ev.version,
      model: ev.model,
      evalPartial: Boolean(ev.partial),
      ...cr,
    }))
  );

  const hasIncompleteLatest = latestPerVersion.some((e) => e.partial);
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#243049] pb-5">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-100">
            Evaluation &amp; Failure Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Historical academic benchmark records (
            <strong className="text-slate-200">
              {devCases.length} development
            </strong>{" "}
            /{" "}
            <strong className="text-slate-200">
              {heldOutCases.length} held-out
            </strong>
            ), kept strictly separate from deterministic application validation
            and live verification sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={splitFilter}
            disabled={readOnlyProduction}
            onChange={(e) =>
              setSplitFilter(e.target.value as EvalSplit | "all")
            }
            className="rounded-md border border-[#243049] bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-teal-500 focus:outline-none disabled:opacity-50"
          >
            <option value="all">
              All Splits ({benchmarkCases.length})
            </option>
            <option value="development">
              Development ({devCases.length})
            </option>
            <option value="held_out">
              Held-Out ({heldOutCases.length})
            </option>
          </select>

          <select
            value={evalMode}
            disabled={readOnlyProduction}
            onChange={(e) => setEvalMode(e.target.value as EvalMode | "all")}
            className="rounded-md border border-[#243049] bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-teal-500 focus:outline-none disabled:opacity-50"
          >
            <option value="all">All Modes</option>
            <option value="atomic">Atomic Claims Only</option>
            <option value="end_to_end">End-to-End Complex</option>
          </select>

          <select
            value={version}
            disabled={readOnlyProduction}
            onChange={(e) =>
              setVersion(e.target.value as PromptVersion | "ALL")
            }
            className="rounded-md border border-[#243049] bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-teal-500 focus:outline-none disabled:opacity-50"
          >
            <option value="ALL">Compare V1, V2 &amp; V3</option>
            <option value="V1">V1 Only</option>
            <option value="V2">V2 Only</option>
            <option value="V3">V3 Only</option>
          </select>

          <button
            type="button"
            disabled={running || readOnlyProduction}
            onClick={handleRunEvaluation}
            title={
              readOnlyProduction
                ? "Disabled in read-only production to prevent API quota exhaustion"
                : "Execute live benchmark batch"
            }
            className="rounded-md bg-teal-600 px-4 py-2 text-xs font-medium text-slate-950 transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {readOnlyProduction
              ? "Benchmark Locked (Production)"
              : running
                ? "Running Benchmark..."
                : "Run Live Evaluation"}
          </button>
        </div>
      </div>

      {readOnlyProduction && (
        <div className="rounded-lg border border-[#243049] bg-[#111827] p-3.5 text-xs text-slate-300">
          <strong className="text-teal-300">Read-Only Production Mode:</strong>{" "}
          Unrestricted multi-case benchmark execution is disabled to protect
          shared Gemini API quota. All historical benchmark runs, temperature
          experiments, failure traces, deterministic validation tests, and
          CSV/JSON exports remain fully accessible.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Version Comparison Table */}
      <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-200">
              Prompt Version Comparison (Latest Historical Benchmark Runs)
            </h3>
            {hasIncompleteLatest && (
              <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                Includes incomplete evaluation run(s) — metrics reflect
                completed cases only
              </span>
            )}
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
            className="rounded border border-[#243049] bg-[#131b2e] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-500/40 disabled:opacity-40"
          >
            Export Evaluation Records (JSON)
          </button>
        </div>

        {latestPerVersion.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No benchmark evaluations recorded yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#243049] text-slate-400">
                  <th className="pb-2.5 font-medium">Version</th>
                  <th className="pb-2.5 font-medium">Split</th>
                  <th className="pb-2.5 font-medium">Cases</th>
                  <th className="pb-2.5 font-medium">Overall Acc.</th>
                  <th className="pb-2.5 font-medium">Atomic Acc.</th>
                  <th className="pb-2.5 font-medium">End-to-End Acc.</th>
                  <th className="pb-2.5 font-medium">Citation Validity</th>
                  <th className="pb-2.5 font-medium">Overconfidence</th>
                  <th className="pb-2.5 font-medium">Avg Latency</th>
                  <th className="pb-2.5 font-medium">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b] text-slate-200">
                {latestPerVersion.map((ev) => (
                  <tr key={ev.evalId}>
                    <td className="py-3 font-mono font-semibold text-teal-300">
                      {ev.version}
                    </td>
                    <td className="py-3 text-slate-400">
                      <span>{ev.splitFilter ?? "all"}</span>
                      {ev.partial && (
                        <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                          INCOMPLETE
                        </span>
                      )}
                    </td>
                    <td className="py-3">{ev.totalCases}</td>
                    <td className="py-3">
                      {Math.round(ev.verdictAccuracy * 100)}%
                    </td>
                    <td className="py-3">
                      {ev.byMode.atomic.totalCases > 0
                        ? `${Math.round(ev.byMode.atomic.verdictAccuracy * 100)}%`
                        : "—"}
                    </td>
                    <td className="py-3">
                      {ev.byMode.end_to_end.totalCases > 0
                        ? `${Math.round(ev.byMode.end_to_end.verdictAccuracy * 100)}%`
                        : "—"}
                    </td>
                    <td className="py-3 text-teal-300">
                      {Math.round(ev.citationValidityRate * 100)}%
                    </td>
                    <td className="py-3 text-amber-300">
                      {Math.round(ev.overconfidenceRate * 100)}%
                    </td>
                    <td className="py-3">{ev.avgLatencyMs}ms</td>
                    <td className="py-3">{ev.totalTokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Controlled Temperature Experiment */}
      {tempRows.length > 0 && (
        <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Controlled Temperature Experiment (V3 r2 Development Split —
                Stage 4)
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Compares Stage 4 temperature 0.0 (frozen) vs. 0.3 on identical
                development inputs.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadJson("truthlens_temperature_experiment.json", tempRows)
              }
              className="rounded border border-[#243049] bg-[#131b2e] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-500/40"
            >
              Export Temperature Experiment (JSON)
            </button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#243049] text-slate-400">
                  <th className="pb-2 font-medium">Stage 4 Temp</th>
                  <th className="pb-2 font-medium">Verdict Acc.</th>
                  <th className="pb-2 font-medium">Citation Validity</th>
                  <th className="pb-2 font-medium">Claims (Agreed/Total)</th>
                  <th className="pb-2 font-medium">Stage 4b Rescues</th>
                  <th className="pb-2 font-medium">Duplicate Claims</th>
                  <th className="pb-2 font-medium">Avg Latency</th>
                  <th className="pb-2 font-medium">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b] text-slate-200">
                {tempRows.map((row) => (
                  <tr key={row.evalId}>
                    <td className="py-2.5 font-mono font-semibold text-teal-300">
                      {row.stage4Temperature.toFixed(1)}
                      {row.stage4Temperature === 0 ? " (Frozen)" : ""}
                    </td>
                    <td className="py-2.5">
                      {Math.round(row.verdictAccuracyOnExpected * 100)}%
                    </td>
                    <td className="py-2.5">
                      {Math.round(row.citationValidityRate * 100)}%
                    </td>
                    <td className="py-2.5">
                      {row.agreedClaims}/{row.totalExtractedClaims} (
                      {row.disagreedClaims} disagreed)
                    </td>
                    <td className="py-2.5">
                      {row.stage4bActivations}/{row.totalCases} cases (
                      {row.stage4bRescues} rescued)
                    </td>
                    <td className="py-2.5">
                      {row.duplicateClaimFailures}
                    </td>
                    <td className="py-2.5">{row.avgLatencyMs}ms</td>
                    <td className="py-2.5">{row.totalTokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Concise Long-Document & V3_r3 Refinement Summary (Internal Pipeline Tests) */}
      {(lcBaselineByVersion.length > 0 ||
        r3Targeted.length > 0 ||
        r3Unseen.length > 0 ||
        r3Dev.length > 0) && (
        <div className="rounded-lg border border-[#243049] bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243049] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Long-Document (467w–10,038w) &amp; V3 r3 Regression Summary
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Measured on <strong className="text-slate-200">gemini-3.5-flash-lite</strong> using internal pipeline runs (kept separate from website HTTP upload/endpoint checks). Held-out historical cases were not re-run on V3 r3.
              </p>
            </div>
            <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
              INTERNAL PIPELINE BENCHMARK
            </span>
          </div>

          {lcBaselineByVersion.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-300">
                7-Case Synthetic Long-Context Suite (467w–10,038w · Unmodified V1 / V2 / V3 r2)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#243049] text-slate-400">
                      <th className="pb-2 pr-3 font-medium">Version</th>
                      <th className="pb-2 pr-3 font-medium">Cases Passed</th>
                      <th className="pb-2 pr-3 font-medium">Expected Claims Matched</th>
                      <th className="pb-2 pr-3 font-medium">Citations Verified</th>
                      <th className="pb-2 pr-3 font-medium">Stage 4b Runs</th>
                      <th className="pb-2 pr-3 font-medium">Avg Latency</th>
                      <th className="pb-2 font-medium">Total Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e293b] text-slate-200">
                    {lcBaselineByVersion.map((row) => (
                      <tr key={`lc-base-${row.version}`}>
                        <td className="py-2 pr-3 font-mono font-semibold text-teal-300">
                          {row.version}
                        </td>
                        <td className="py-2 pr-3">
                          {row.passed}/{row.cases}
                        </td>
                        <td className="py-2 pr-3">
                          {row.matched}/{row.expected}
                        </td>
                        <td className="py-2 pr-3">
                          {row.citV}/{row.citT}
                        </td>
                        <td className="py-2 pr-3">{row.disagreements}</td>
                        <td className="py-2 pr-3">{row.avgLatencyMs}ms</td>
                        <td className="py-2">{row.totalTokens.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Note: V1 and V2 achieved 7/7 with ~37k–46k tokens; V3 (r2) used 110k tokens and failed 1 claim (`lc-07` C3 Zurich lease) due to disjoint-location conflation plus 2 spurious Stage 4b triggers from Stage 4 bare-array JSON.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            {r3Targeted.length > 0 && (
              <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
                <div className="font-semibold text-teal-300">
                  V3 r3 Targeted Retest (lc-03, lc-06, lc-07)
                </div>
                <div className="mt-1.5 text-slate-200">
                  <strong>{r3Targeted.filter((c) => c.r3.passed).length}/{r3Targeted.length} PASS</strong>{" "}
                  (lc-07 fixed: 1/2 → 2/2)
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Spurious Stage 4b on lc-03 &amp; lc-06 eliminated (0 triggers); lc-07 C2 valve-fatigue split noted as legitimate causal decomposition.
                </p>
              </div>
            )}
            {r3Unseen.length > 0 && (
              <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
                <div className="font-semibold text-teal-300">
                  V3 r3 Unseen Generalisation (1,417w–2,600w)
                </div>
                <div className="mt-1.5 text-slate-200">
                  <strong>{r3Unseen.filter((r) => r.passed).length}/{r3Unseen.length} PASS</strong>{" "}
                  ({r3Unseen.reduce((s, r) => s + r.matchedVerdicts, 0)}/
                  {r3Unseen.reduce((s, r) => s + r.expectedClaimsCount, 0)} verdicts)
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Tested disjoint labs/compounds, Q4-vs-Q1 timeframe mismatch, maritime causal cause, and dual-source facility conflicts.
                </p>
              </div>
            )}
            {r3Dev.length > 0 && (
              <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
                <div className="font-semibold text-teal-300">
                  V3 r3 Frozen Dev Regression (6 cases)
                </div>
                <div className="mt-1.5 text-slate-200">
                  <strong>{r3Dev.filter((r) => r.passed).length}/{r3Dev.length} PASS</strong>{" "}
                  ({r3Dev.reduce((s, r) => s + r.matchedVerdicts, 0)}/
                  {r3Dev.reduce((s, r) => s + r.expectedClaimsCount, 0)} verdicts)
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Retest resolved initial dev-06 regression (unnamed PM title) &amp; repetition loop via 4,096 output-token cap.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Major Observed Failures & Lessons Learned */}
      <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <h3 className="text-sm font-semibold text-slate-200">
          Major Observed Failures &amp; Prompt Engineering Lessons Learned
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-amber-300">1. Ambiguous Title Conflation (`dev-06`)</div>
            <p className="mt-1 text-slate-400">
              Both V3 r1 and early r3 used outside knowledge to equate unnamed &ldquo;our pm&rdquo; in S1 with Narendar Modi. Explicitly banning unlinked source-side role/pronoun mapping fixed it without affecting multi-entity checks.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-amber-300">2. Disjoint Entity Substitution (`lc-07` 10k words)</div>
            <p className="mt-1 text-slate-400">
              V3 (r2) cited Geneva lease renewal to mark a Zurich lease claim Contradicted with High confidence. Requiring explicit entity/location/date matching + blocking High confidence on off-scope evidence resolved it.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-amber-300">3. Schema Drift &amp; Spurious Disagreements</div>
            <p className="mt-1 text-slate-400">
              Without strict OpenAPI `responseSchema`, Stage 4 emitted bare JSON arrays, causing silent coercion to `Insufficient Evidence` and bogus Stage 4b triggers. Strict validators now throw HTTP 502 instead of hiding errors.
            </p>
          </div>
          <div className="rounded border border-[#1e293b] bg-[#090e1a] p-3">
            <div className="font-semibold text-amber-300">4. Simpler Prompts Often Win on Cost &amp; Speed</div>
            <p className="mt-1 text-slate-400">
              Single-pass V2 achieved 7/7 on long documents at ~46k tokens vs ~83k–110k tokens for 5-stage V3, proving prompt complexity should match the risk profile rather than being assumed superior.
            </p>
          </div>
        </div>
      </div>

      {/* Expandable Archives: Detailed Test Table, Website Validation, Iterations, Raw Failures */}
      <details className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-slate-200">
              Expand Detailed Historical Test Table ({allCaseRows.length} Case Results)
            </span>
            <span className="ml-2 text-xs text-slate-400">
              (Labels marked <span className="text-amber-300">PROVISIONAL</span>)
            </span>
          </div>
          <button
            type="button"
            disabled={allCaseRows.length === 0}
            onClick={(e) => {
              e.preventDefault();
              exportTestTableCsv();
            }}
            className="rounded border border-[#243049] bg-[#131b2e] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-500/40 disabled:opacity-40"
          >
            Export Test Table CSV
          </button>
        </summary>

        {allCaseRows.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No evaluation results available.
          </p>
        ) : (
          <div className="mt-4 max-h-96 overflow-auto border-t border-[#243049] pt-3">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#111827]">
                <tr className="border-b border-[#243049] text-slate-400">
                  <th className="pb-2 pr-3 font-medium">ID</th>
                  <th className="pb-2 pr-3 font-medium">Split</th>
                  <th className="pb-2 pr-3 font-medium">Category</th>
                  <th className="pb-2 pr-3 font-medium">Ver.</th>
                  <th className="pb-2 pr-3 font-medium">Expected</th>
                  <th className="pb-2 pr-3 font-medium">Actual</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Observed Issue</th>
                  <th className="pb-2 font-medium">Trace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b] text-slate-300">
                {allCaseRows.slice(0, 60).map((r, idx) => (
                  <tr key={`${r.runId}-${idx}`}>
                    <td className="py-2 pr-3 font-mono text-slate-200">
                      {r.caseId}
                    </td>
                    <td className="py-2 pr-3 text-[11px] text-slate-400">
                      {r.split}
                      {r.evalPartial && (
                        <span className="ml-1 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] text-amber-300">
                          partial
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3">{r.category}</td>
                    <td className="py-2 pr-3 font-mono text-teal-300">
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
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          r.passed
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {r.passed ? "PASS" : "FAIL"}
                      </span>
                    </td>
                    <td
                      className="max-w-[180px] truncate py-2 pr-3 text-slate-400"
                      title={r.observedIssue}
                    >
                      {r.observedIssue}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => onInspectRunInWorkflow(r.runId)}
                        className="text-teal-400 hover:text-teal-300"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>

      <details className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-slate-200">
              Application &amp; Website Input Validation Tests ({appValidationResults.length} Recorded)
            </span>
            <span className="ml-2 text-xs text-slate-400">
              (Deterministic HTTP/upload boundary checks — zero LLM calls)
            </span>
          </div>
          <button
            type="button"
            disabled={runningAppVal}
            onClick={(e) => {
              e.preventDefault();
              handleRunAppValidation();
            }}
            className="rounded border border-[#243049] bg-[#131b2e] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-500/40 disabled:opacity-50"
          >
            {runningAppVal ? "Running..." : "Run Validation Tests"}
          </button>
        </summary>

        <div className="mt-4 border-t border-[#243049] pt-3">
          {appValidationResults.length === 0 ? (
            <p className="text-sm text-slate-500">
              Click &ldquo;Run Validation Tests&rdquo; to execute the application
              validation suite.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#243049] text-slate-400">
                    <th className="pb-2 pr-3 font-medium">ID</th>
                    <th className="pb-2 pr-3 font-medium">Category</th>
                    <th className="pb-2 pr-3 font-medium">Input</th>
                    <th className="pb-2 pr-3 font-medium">Expected</th>
                    <th className="pb-2 pr-3 font-medium">Actual</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e293b] text-slate-300">
                  {appValidationResults.map((av) => (
                    <tr key={av.testId}>
                      <td className="py-2 pr-3 font-mono">{av.testId}</td>
                      <td className="py-2 pr-3">{av.category}</td>
                      <td className="py-2 pr-3 text-slate-400">
                        {av.inputSummary}
                      </td>
                      <td className="py-2 pr-3">{av.expectedBehavior}</td>
                      <td className="py-2 pr-3 text-slate-400">
                        {av.actualBehavior}
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            av.passed
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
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
      </details>

      <details className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-200">
            Prompt Iteration Log ({promptIterations.length} Logged Revisions)
          </span>
          <button
            type="button"
            disabled={promptIterations.length === 0}
            onClick={(e) => {
              e.preventDefault();
              exportIterationLogCsv();
            }}
            className="rounded border border-[#243049] bg-[#131b2e] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-500/40 disabled:opacity-40"
          >
            Export Iteration Log CSV
          </button>
        </summary>

        <div className="mt-4 space-y-3 border-t border-[#243049] pt-3">
          {promptIterations.map((it) => (
            <div
              key={it.iterationId}
              className="rounded border border-[#1e293b] bg-[#090e1a] p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-2">
                <span className="font-mono font-semibold text-teal-300">
                  {it.iterationId} — {it.savedPromptVersion}
                </span>
                <span className="text-slate-500">
                  {it.modelConfig} · {it.executionTimeMs}ms · {it.tokenUsage}{" "}
                  tok
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-2">
                <div>
                  <strong className="text-slate-300">Observed Failure:</strong>{" "}
                  <span className="text-rose-200/90">{it.observedFailure}</span>
                </div>
                <div>
                  <strong className="text-slate-300">
                    Reason for Modification:
                  </strong>{" "}
                  <span className="text-slate-400">
                    {it.reasonForModification}
                  </span>
                </div>
                <div>
                  <strong className="text-slate-300">
                    Changes Introduced:
                  </strong>{" "}
                  <span className="text-slate-400">
                    {it.changesIntroduced}
                  </span>
                </div>
                <div>
                  <strong className="text-slate-300">Retest Results:</strong>{" "}
                  <span className="text-teal-200">{it.retestResults}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </details>

      <details className="rounded-lg border border-[#243049] bg-[#111827] p-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-200">
          Raw Historical Failure Records ({allFailures.length})
        </summary>
        <div className="mt-4 border-t border-[#243049] pt-3">
          {allFailures.length === 0 ? (
            <p className="text-sm text-slate-500">
              No failures recorded in the stored evaluation runs.
            </p>
          ) : (
            <div className="space-y-2.5">
              {allFailures.slice(0, 25).map((f, idx) => (
                <div
                  key={idx}
                  className="rounded border border-rose-500/25 bg-[#090e1a] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#1e293b] px-1.5 py-0.5 font-mono text-[11px] text-teal-300">
                        {f.version}
                      </span>
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-medium text-rose-300">
                        {f.failureType}
                      </span>
                      <span className="font-medium text-slate-200">
                        {f.caseTitle}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {f.split} · {f.evalMode}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="text-slate-400">
                      <strong>Expected:</strong> {f.expected}
                    </div>
                    <div className="text-rose-200">
                      <strong>Actual:</strong> {f.actual}
                    </div>
                  </div>
                  <p className="mt-1.5 text-slate-400">{f.details}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
