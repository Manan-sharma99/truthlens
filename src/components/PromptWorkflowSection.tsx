"use client";

import { useState } from "react";
import {
  ARCHIVED_CONFIGURATIONS,
  EVOLUTION_CASE_STUDIES,
  PROMPT_TECHNIQUES,
  VERSION_COMPARISON_ROWS,
} from "@/lib/academic-reference";
import { downloadJson } from "@/lib/download";
import type {
  PromptIterationEntry,
  PromptTemplate,
  VerificationRun,
} from "@/lib/types";

interface PromptWorkflowSectionProps {
  templates: PromptTemplate[];
  runs: VerificationRun[];
  sessionRunIds: Set<string>;
  selectedRunId: string | null;
  onSelectRunId: (runId: string) => void;
  promptIterations?: PromptIterationEntry[];
}

type WorkflowSubsection = "compare" | "workflows" | "techniques" | "evolution";
type WorkflowChartVersion = "V1" | "V2" | "V3" | "V3_r3";

interface StageMeta {
  key: string;
  stageNumber: number;
  label: string;
  title: string;
  explanation: string;
  technique: string;
  receives: string;
  produces: string;
  fileMatch: string;
  conditional?: boolean;
}

const V3_STAGE_METAS: StageMeta[] = [
  {
    key: "s1",
    stageNumber: 1,
    label: "Stage 1",
    title: "Claim Extraction",
    explanation:
      "Separates compound claims or questions into minimal atomic factual propositions and records unresolved entities (pronouns or generic titles) before checking evidence.",
    technique: "Task decomposition, question-to-statement normalization, delimiter tagging (<untrusted_claim>)",
    receives: "Raw user claimInput",
    produces: "claims[] + unresolvedClaimEntities[]",
    fileMatch: "01_claim_extraction",
  },
  {
    key: "s2",
    stageNumber: 2,
    label: "Stage 2",
    title: "Evidence Analysis",
    explanation:
      "Scans supplied reference material for exact verbatim supporting/contradicting quotes, disconfirming caveats, and entity/location/date limitations without assuming unstated identities.",
    technique: "Evidence-first retrieval prompting, delimiter isolation (<reference_sources>), entity/scope matching",
    receives: "claims[] + unresolvedClaimEntities[] + full supplied sources",
    produces: "evidenceMap[] (quotes, stance, disconfirmingEvidence, contextualLimitations) + identityResolution[]",
    fileMatch: "02_evidence_analysis",
  },
  {
    key: "s3",
    stageNumber: 3,
    label: "Stage 3",
    title: "Primary Verification",
    explanation:
      "Assigns the initial per-claim verdict strictly from Stage 2 curated evidence and identity resolution—never touching outside knowledge or Stage 4.",
    technique: "Context-isolated reasoning, strict ambiguity/conflict constraints, missingInformation generation",
    receives: "claims[] + Stage 2 evidenceMap[] & identityResolution[] ONLY",
    produces: "verifications[] (verdict, explanation, citations, missingInformation/requiredEvidence)",
    fileMatch: "03_claim_verification",
  },
  {
    key: "s4",
    stageNumber: 4,
    label: "Stage 4",
    title: "Blind Independent Verifier",
    explanation:
      "Performs an isolated second verification directly on the original documents without ever seeing Stage 2 or Stage 3 outputs, challenging entity conflation and hidden assumptions.",
    technique: "Blind architectural cross-check (NOT classical sampling self-consistency), critical role framing, temp 0.0",
    receives: "claims[] + full original sources ONLY (zero visibility into Stage 2 or Stage 3)",
    produces: "independentVerifications[] (verdict, explanation, citations, unresolvedIdentities)",
    fileMatch: "04_independent_verification",
  },
  {
    key: "s4b",
    stageNumber: 4.5,
    label: "Stage 4b",
    title: "Conditional Disagreement Review",
    explanation:
      "Invoked ONLY when Stage 3 and Stage 4 reach different verdicts on a claim; audits both positions against raw text and checks if citations actually entail the verdict.",
    technique: "Conditional disagreement adjudication + evidence-entailment audit",
    receives: "Only claims where Stage 3 verdict ≠ Stage 4 verdict + original sources",
    produces: "adjudications[] (finalVerdict, evidenceSupportsVerdict, finalExplanation, finalCitations)",
    fileMatch: "04b_disagreement_reviewer",
    conditional: true,
  },
  {
    key: "s5",
    stageNumber: 5,
    label: "Stage 5",
    title: "Final Report Generation",
    explanation:
      "Synthesizes an objective summary and methodology note strictly from finalized claims, paired with deterministic TypeScript verbatim citation checks and confidence scoring.",
    technique: "Neutral summary synthesis + deterministic code citation validation & confidence capping",
    receives: "Finalized claims (after S4b if any) + verified citation counts + agreement status",
    produces: "Overall executive summary & methodologyNote",
    fileMatch: "05_report_generation",
  },
];

export function PromptWorkflowSection({
  templates,
  runs,
  sessionRunIds,
  selectedRunId,
  onSelectRunId,
  promptIterations = [],
}: PromptWorkflowSectionProps) {
  const [subsection, setSubsection] = useState<WorkflowSubsection>(
    selectedRunId ? "workflows" : "compare"
  );
  const [chartVersion, setChartVersion] = useState<WorkflowChartVersion>("V3");
  const [inspectSourceMode, setInspectSourceMode] = useState<
    "template" | "execution"
  >(selectedRunId ? "execution" : "template");
  const [selectedStageKey, setSelectedStageKey] = useState<string>("s1");
  const [selectedTechniqueId, setSelectedTechniqueId] = useState<string>(
    PROMPT_TECHNIQUES[0].id
  );
  const [selectedArchiveLabel, setSelectedArchiveLabel] =
    useState<string>("V3 r3");

  const activeRun =
    runs.find((r) => r.runId === selectedRunId) ?? runs[0] ?? null;

  const effectiveChartVersion: WorkflowChartVersion =
    inspectSourceMode === "execution" && activeRun
      ? (activeRun.version as WorkflowChartVersion)
      : chartVersion;

  const singlePassTemplate =
    effectiveChartVersion === "V1"
      ? templates.find((t) => t.version === "V1")
      : effectiveChartVersion === "V2"
        ? templates.find((t) => t.version === "V2")
        : null;

  const v3StageMeta =
    V3_STAGE_METAS.find((m) => m.key === selectedStageKey) ?? V3_STAGE_METAS[0];

  const v3StageTemplate =
    effectiveChartVersion === "V3" || effectiveChartVersion === "V3_r3"
      ? templates.find(
          (t) =>
            t.version === effectiveChartVersion &&
            t.id.includes(
              v3StageMeta.key === "s4b"
                ? "4b"
                : `stage-${v3StageMeta.stageNumber}`
            )
        )
      : null;

  const matchingExecutionStage = (() => {
    if (inspectSourceMode !== "execution" || !activeRun) return null;
    if (effectiveChartVersion === "V1" || effectiveChartVersion === "V2") {
      return activeRun.stages[0] ?? null;
    }
    return (
      activeRun.stages.find(
        (st) =>
          st.templateId.includes(
            v3StageMeta.key === "s4b" ? "4b" : `stage-${v3StageMeta.stageNumber}`
          ) ||
          st.stageName.toLowerCase().includes(v3StageMeta.title.toLowerCase())
      ) ?? null
    );
  })();

  const activeRunStage4bRan = activeRun
    ? activeRun.stages.some(
        (s) =>
          s.templateId.includes("4b") ||
          s.stageName.toLowerCase().includes("disagreement")
      )
    : false;

  const activeTechnique =
    PROMPT_TECHNIQUES.find((t) => t.id === selectedTechniqueId) ??
    PROMPT_TECHNIQUES[0];

  const isLiveSessionRun = activeRun ? sessionRunIds.has(activeRun.runId) : false;

  return (
    <div className="space-y-8">
      {/* Header + 4 Clear Subsection Tabs */}
      <div className="space-y-4 border-b border-[#E5E2DC] pb-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#111827]">
            Prompt Workflow &amp; Engineering Architecture
          </h2>
          <p className="mt-1 text-sm text-[#4B5563]">
            Compare prompting architectures, step through interactive stage workflows with genuine execution traces, study implemented techniques, and trace `r0 → r3` prompt evolution.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#E5E2DC] bg-white p-1">
          {(
            [
              { id: "compare", label: "1. Compare Prompt Versions" },
              { id: "workflows", label: "2. Interactive Workflows" },
              { id: "techniques", label: "3. Prompt Engineering Techniques" },
              { id: "evolution", label: "4. Prompt Evolution (r0 → r3)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubsection(tab.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium transition ${
                subsection === tab.id
                  ? "bg-indigo-700 text-white"
                  : "text-[#4B5563] hover:bg-[#F3F1EC] hover:text-[#111827]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SUBSECTION 1: COMPARE PROMPT VERSIONS                                  */}
      {/* ===================================================================== */}
      {subsection === "compare" && (
        <section className="space-y-6">
          <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
            <h3 className="text-base font-semibold text-[#111827]">
              Comparative Architecture Specification (`V1`, `V2`, `V3 r2`, `V3 r3`)
            </h3>
            <p className="mt-1 text-xs text-[#4B5563]">
              Derived directly from the active external JSON templates (`prompts/v1/`, `prompts/v2/`, `prompts/v3/`, `prompts/v3_r3/`) and orchestrator (`src/lib/pipeline.ts`).
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563]">
                    <th className="p-3 font-semibold">Dimension</th>
                    <th className="p-3 font-semibold">V1 (r0 Baseline)</th>
                    <th className="p-3 font-semibold">V2 (r2 Frozen)</th>
                    <th className="p-3 font-semibold">V3 (r2 Frozen)</th>
                    <th className="p-3 font-semibold text-indigo-700">
                      V3 r3 (Experimental)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC] text-[#4B5563]">
                  {VERSION_COMPARISON_ROWS.map((row) => (
                    <tr key={row.dimension} className="align-top">
                      <td className="p-3 font-semibold text-[#111827]">
                        {row.dimension}
                      </td>
                      <td className="p-3">{row.v1}</td>
                      <td className="p-3">{row.v2}</td>
                      <td className="p-3">{row.v3r2}</td>
                      <td className="p-3 bg-indigo-50/25 text-[#111827]">
                        {row.v3r3}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* SUBSECTION 2: INTERACTIVE WORKFLOWS                                   */}
      {/* ===================================================================== */}
      {subsection === "workflows" && (
        <section className="space-y-6">
          {/* Controls: Inspect Mode (Template vs Genuine Run) & Version */}
          <div className="rounded-xl border border-[#E5E2DC] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  Data Source:
                </span>
                <button
                  type="button"
                  onClick={() => setInspectSourceMode("template")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    inspectSourceMode === "template"
                      ? "border-indigo-700 bg-indigo-700 text-white"
                      : "border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563]"
                  }`}
                >
                  Template Blueprint Preview
                </button>
                <button
                  type="button"
                  disabled={runs.length === 0}
                  onClick={() => setInspectSourceMode("execution")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                    inspectSourceMode === "execution"
                      ? "border-indigo-700 bg-indigo-700 text-white"
                      : "border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563]"
                  }`}
                >
                  Actual Recorded Execution ({runs.length})
                </button>
              </div>

              {inspectSourceMode === "template" && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["V1", "V2", "V3", "V3_r3"] as const).map((ver) => (
                    <button
                      key={ver}
                      type="button"
                      onClick={() => setChartVersion(ver)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        chartVersion === ver
                          ? "border-indigo-700 bg-indigo-50 text-indigo-800"
                          : "border-[#E5E2DC] bg-white text-[#4B5563] hover:text-[#111827]"
                      }`}
                    >
                      {ver === "V3"
                        ? "V3 (r2)"
                        : ver === "V3_r3"
                          ? "V3 r3"
                          : ver}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {inspectSourceMode === "execution" && runs.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DC] pt-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        isLiveSessionRun
                          ? "bg-indigo-50 text-indigo-800"
                          : "bg-[#F3F1EC] text-[#4B5563]"
                      }`}
                    >
                      {isLiveSessionRun
                        ? "Live Session Execution"
                        : "Historical Execution Record"}
                    </span>
                    {activeRun && (
                      <span className="text-[#6B7280]">
                        {activeRun.version} · {activeRun.modelConfig.model} ·{" "}
                        {activeRun.stages.length} calls ·{" "}
                        {activeRun.metrics.totalLatencyMs}ms
                      </span>
                    )}
                  </div>
                  <select
                    value={activeRun?.runId ?? ""}
                    onChange={(e) => onSelectRunId(e.target.value)}
                    className="w-full rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-2 text-xs text-[#111827] focus:border-indigo-500 focus:outline-none"
                  >
                    {runs.map((r) => {
                      const tag = sessionRunIds.has(r.runId)
                        ? "LIVE"
                        : "HISTORICAL";
                      return (
                        <option key={r.runId} value={r.runId}>
                          [{tag}] [{r.version}]{" "}
                          {new Date(r.createdAt).toLocaleString()} —{" "}
                          {r.claimInput.slice(0, 80)}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {activeRun && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadJson(
                        `truthlens_trace_${activeRun.version}_${activeRun.runId.slice(0, 8)}.json`,
                        activeRun
                      )
                    }
                    className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#111827] hover:border-indigo-300"
                  >
                    Download Trace JSON
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Workflow Architecture Diagram: Single-Pass (V1 / V2) */}
          {(effectiveChartVersion === "V1" || effectiveChartVersion === "V2") && (
            <div className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-[#111827]">
                  {effectiveChartVersion === "V1"
                    ? "V1 Architecture: Zero-Shot Single-Pass Workflow"
                    : "V2 Architecture: Structured Single-Pass Workflow (Roles + Constraints + 3 Examples)"}
                </h3>
                <p className="mt-1 text-xs text-[#4B5563]">
                  {effectiveChartVersion === "V1"
                    ? "Passes the claim and sources once using minimal instructions and no few-shot examples."
                    : "Wraps inputs inside delimiter tags, applies strict grounding/conflict rules + 3 generalizable examples in a single Gemini call, then validates verbatim citations and confidence in code."}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4 text-xs">
                  <div className="font-semibold text-[#111827]">
                    1. Delimited Input Preparation
                  </div>
                  <p className="mt-1 text-[#4B5563]">
                    {effectiveChartVersion === "V1"
                      ? "Raw claim + reference text injected directly."
                      : "Claim wrapped in <untrusted_claim>; sources escaped and wrapped in <reference_source>."}
                  </p>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 text-xs">
                  <div className="font-semibold text-indigo-800">
                    2. Single Gemini API Call ({singlePassTemplate?.id})
                  </div>
                  <p className="mt-1 text-[#4B5563]">
                    {effectiveChartVersion === "V1"
                      ? "Extracts claims & assigns verdicts in 1 zero-shot pass (temp 0.2)."
                      : "Applies role framing, ambiguity/conflict/causation constraints, and 3 few-shot examples (temp 0.1)."}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4 text-xs">
                  <div className="font-semibold text-[#111827]">
                    3. Deterministic Citation &amp; Confidence
                  </div>
                  <p className="mt-1 text-[#4B5563]">
                    Code verifies every quoted substring exists verbatim and computes Verdict vs Factual Truth confidence.
                  </p>
                </div>
              </div>

              {singlePassTemplate && (
                <div className="space-y-4 border-t border-[#E5E2DC] pt-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#111827]">
                      Template &amp; Stage Details ({singlePassTemplate.id})
                    </span>
                    <span className="font-mono text-[#6B7280]">
                      temp: {matchingExecutionStage?.temperature ?? singlePassTemplate.temperature}
                      {matchingExecutionStage
                        ? ` · ${matchingExecutionStage.latencyMs}ms · ${matchingExecutionStage.inputTokens}+${matchingExecutionStage.outputTokens} tok`
                        : ""}
                    </span>
                  </div>

                  <details className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3">
                    <summary className="cursor-pointer font-medium text-[#111827]">
                      Prompt Templates (System Prompt + User Template)
                    </summary>
                    <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                          System Prompt
                        </div>
                        <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DC] bg-white p-3 font-mono text-[11px] text-[#111827]">
                          {singlePassTemplate.systemPrompt}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                          User Prompt Template
                        </div>
                        <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DC] bg-white p-3 font-mono text-[11px] text-[#111827]">
                          {singlePassTemplate.userTemplate}
                        </pre>
                      </div>
                    </div>
                  </details>

                  {inspectSourceMode === "execution" && matchingExecutionStage ? (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                          Genuine Input Passed ({isLiveSessionRun ? "Live Run" : "Historical Record"})
                        </div>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3 font-mono text-[11px] text-[#111827]">
                          {matchingExecutionStage.renderedUserPrompt}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                          Genuine Model Output
                        </div>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3 font-mono text-[11px] text-[#111827]">
                          {matchingExecutionStage.rawOutput}
                        </pre>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3 text-xs text-[#6B7280]">
                      Template preview mode: switch <strong className="text-[#111827]">Data Source</strong> to <strong className="text-[#111827]">Actual Recorded Execution</strong> above to inspect genuine model inputs and outputs from a saved run.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Workflow Architecture Diagram: Multi-Stage (V3 & V3_r3) */}
          {(effectiveChartVersion === "V3" ||
            effectiveChartVersion === "V3_r3") && (
            <div className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-6">
              <div>
                <h3 className="text-base font-semibold text-[#111827]">
                  {effectiveChartVersion === "V3_r3"
                    ? "V3 r3 Multi-Stage Architecture (Scope-Matched + OpenAPI Schemas)"
                    : "V3 (r2 Frozen) Multi-Stage Architecture"}
                </h3>
                <p className="mt-1 text-xs text-[#4B5563]">
                  Click any stage below to inspect its purpose, technique, prompt templates, and genuine run inputs/outputs. Notice that <strong>Stage 4 (Blind Independent Verifier)</strong> runs on a logically separate branch receiving extracted claims and raw documents <em>without</em> Stage 2 or Stage 3 outputs.
                </p>
              </div>

              {/* Parallel Branching Diagram */}
              <div className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-stretch">
                  {/* Stage 1 */}
                  <button
                    type="button"
                    onClick={() => setSelectedStageKey("s1")}
                    className={`rounded-lg border p-3.5 text-left transition lg:col-span-2 ${
                      selectedStageKey === "s1"
                        ? "border-indigo-700 bg-indigo-50/70"
                        : "border-[#E5E2DC] bg-white hover:border-indigo-300"
                    }`}
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                      Stage 1
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#111827]">
                      Claim Extraction
                    </div>
                    <div className="mt-1 text-[11px] text-[#6B7280]">
                      Atomic claims + unresolved entities
                    </div>
                  </button>

                  {/* Parallel Verification Branches */}
                  <div className="space-y-2.5 lg:col-span-5">
                    {/* Primary Branch: Stage 2 -> Stage 3 */}
                    <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#E5E2DC] bg-white p-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedStageKey("s2")}
                        className={`rounded-md border p-2.5 text-left transition ${
                          selectedStageKey === "s2"
                            ? "border-indigo-700 bg-indigo-50/70"
                            : "border-[#E5E2DC] bg-[#FAF9F6] hover:border-indigo-300"
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase text-indigo-700">
                          Stage 2 (Branch A)
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-[#111827]">
                          Evidence Analysis
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#6B7280]">
                          Quotes + limitations
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedStageKey("s3")}
                        className={`rounded-md border p-2.5 text-left transition ${
                          selectedStageKey === "s3"
                            ? "border-indigo-700 bg-indigo-50/70"
                            : "border-[#E5E2DC] bg-[#FAF9F6] hover:border-indigo-300"
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase text-indigo-700">
                          Stage 3 (S2 Only)
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-[#111827]">
                          Primary Verification
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#6B7280]">
                          Sees Stage 2 evidence only
                        </div>
                      </button>
                    </div>

                    {/* Independent Branch: Stage 4 (Blind) */}
                    <button
                      type="button"
                      onClick={() => setSelectedStageKey("s4")}
                      className={`w-full rounded-lg border p-3 text-left transition ${
                        selectedStageKey === "s4"
                          ? "border-indigo-700 bg-indigo-50/70"
                          : "border-dashed border-indigo-300 bg-white hover:border-indigo-500"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase text-indigo-700">
                          Stage 4 (Independent Blind Branch)
                        </span>
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-800">
                          Zero S2/S3 Access
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#111827]">
                        Blind Independent Verification (Claims + Original Sources Only)
                      </div>
                    </button>
                  </div>

                  {/* Merge -> Conditional Stage 4b */}
                  <button
                    type="button"
                    onClick={() => setSelectedStageKey("s4b")}
                    className={`rounded-lg border p-3.5 text-left transition lg:col-span-3 ${
                      selectedStageKey === "s4b"
                        ? "border-amber-600 bg-amber-50/70"
                        : "border-amber-200 bg-amber-50/30 hover:border-amber-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-semibold uppercase text-amber-800">
                        Stage 4b (Conditional)
                      </span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                        If S3 ≠ S4
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#111827]">
                      Disagreement Review
                    </div>
                    <div className="mt-1 text-[11px] text-[#4B5563]">
                      Skipped if S3 &amp; S4 agree; adjudicates splits on raw sources.
                    </div>
                    {inspectSourceMode === "execution" && activeRun && (
                      <div className="mt-2 text-[10px] font-semibold text-[#111827]">
                        {activeRunStage4bRan
                          ? "Status in selected run: EXECUTED"
                          : "Status in selected run: SKIPPED (verifiers agreed)"}
                      </div>
                    )}
                  </button>

                  {/* Stage 5 + Code Validation */}
                  <button
                    type="button"
                    onClick={() => setSelectedStageKey("s5")}
                    className={`rounded-lg border p-3.5 text-left transition lg:col-span-2 ${
                      selectedStageKey === "s5"
                        ? "border-indigo-700 bg-indigo-50/70"
                        : "border-[#E5E2DC] bg-white hover:border-indigo-300"
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase text-emerald-800">
                      Stage 5 + Code
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#111827]">
                      Final Report
                    </div>
                    <div className="mt-1 text-[11px] text-[#6B7280]">
                      Verbatim quote check + confidence + summary
                    </div>
                  </button>
                </div>
              </div>

              {/* Selected Stage Detail Panel */}
              <div className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DC] pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-indigo-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {v3StageMeta.label}
                    </span>
                    <h4 className="text-sm font-semibold text-[#111827]">
                      {v3StageMeta.title}
                    </h4>
                  </div>

                  <div className="font-mono text-xs text-[#6B7280]">
                    {v3StageTemplate ? `${v3StageTemplate.id} · temp ${v3StageTemplate.temperature}` : v3StageMeta.fileMatch}
                    {matchingExecutionStage
                      ? ` · ${matchingExecutionStage.latencyMs}ms · ${matchingExecutionStage.inputTokens}+${matchingExecutionStage.outputTokens} tok`
                      : ""}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
                  <div>
                    <div className="font-semibold text-[#111827]">Explanation (What &amp; Why)</div>
                    <p className="mt-1 leading-relaxed text-[#4B5563]">
                      {v3StageMeta.explanation}
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-[#111827]">Prompt Engineering Technique</div>
                    <p className="mt-1 leading-relaxed text-[#4B5563]">
                      {v3StageMeta.technique}
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-[#111827]">Stage Receives</div>
                    <p className="mt-1 font-mono text-[11px] text-[#4B5563]">
                      {v3StageMeta.receives}
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-[#111827]">Stage Produces</div>
                    <p className="mt-1 font-mono text-[11px] text-[#4B5563]">
                      {v3StageMeta.produces}
                    </p>
                  </div>
                </div>

                {/* Exact Prompt Templates */}
                {v3StageTemplate && (
                  <details className="rounded-lg border border-[#E5E2DC] bg-white p-3.5 text-xs">
                    <summary className="cursor-pointer font-medium text-indigo-700">
                      View Exact Prompt Templates ({v3StageTemplate.id})
                    </summary>
                    <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                          System Prompt
                        </div>
                        <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DC] bg-[#FAF9F6] p-3 font-mono text-[11px] text-[#111827]">
                          {v3StageTemplate.systemPrompt}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                          User Template
                        </div>
                        <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DC] bg-[#FAF9F6] p-3 font-mono text-[11px] text-[#111827]">
                          {v3StageTemplate.userTemplate}
                        </pre>
                      </div>
                    </div>
                  </details>
                )}

                {/* Genuine Execution Input & Output (Never Fabricated from Templates) */}
                {inspectSourceMode === "execution" ? (
                  matchingExecutionStage ? (
                    <div className="space-y-2 border-t border-[#E5E2DC] pt-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#111827]">
                          {isLiveSessionRun ? "Live Execution" : "Historical Record"} Input &amp; Output
                        </span>
                        <span className="font-mono text-[#6B7280]">
                          Model: {activeRun?.modelConfig.model} · Temp:{" "}
                          {matchingExecutionStage.temperature} ·{" "}
                          {matchingExecutionStage.latencyMs}ms ·{" "}
                          {matchingExecutionStage.inputTokens} in /{" "}
                          {matchingExecutionStage.outputTokens} out
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div>
                          <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                            Actual Rendered Input
                          </div>
                          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-[#E5E2DC] bg-white p-3 font-mono text-[11px] text-[#111827]">
                            {matchingExecutionStage.renderedUserPrompt}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                            Genuine Model Output
                          </div>
                          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-[#E5E2DC] bg-white p-3 font-mono text-[11px] text-[#111827]">
                            {matchingExecutionStage.rawOutput}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#E5E2DC] bg-white p-3 text-xs text-[#6B7280]">
                      This stage did not execute in the selected run (for example, Stage 4b only executes when Stage 3 and Stage 4 disagree).
                    </div>
                  )
                ) : (
                  <div className="rounded-lg border border-[#E5E2DC] bg-white p-3 text-xs text-[#6B7280]">
                    Currently inspecting static <strong className="text-[#111827]">Template Blueprint Preview</strong>. Select <strong className="text-[#111827]">Actual Recorded Execution</strong> above to examine genuine inputs and Gemini outputs from a saved run.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* SUBSECTION 3: PROMPT ENGINEERING TECHNIQUES                           */}
      {/* ===================================================================== */}
      {subsection === "techniques" && (
        <section className="space-y-6">
          <div className="rounded-xl border border-[#E5E2DC] bg-white p-6">
            <h3 className="text-base font-semibold text-[#111827]">
              Implemented Prompt Engineering Techniques ({PROMPT_TECHNIQUES.length})
            </h3>
            <p className="mt-1 text-xs text-[#4B5563]">
              Every technique documented below is genuinely implemented in this repository—separating what was intended from what benchmark experiments actually demonstrated.
            </p>

            <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 text-xs text-[#111827]">
              <strong>Methodological Note:</strong> TruthLens Stage 4 is <strong>blind dual-verifier cross-checking</strong> using an isolated critical prompt at `temp = 0.0`—not classical stochastic multi-sample self-consistency majority voting.
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Technique Navigation Column */}
              <div className="space-y-1 lg:col-span-4">
                {PROMPT_TECHNIQUES.map((tech) => (
                  <button
                    key={tech.id}
                    type="button"
                    onClick={() => setSelectedTechniqueId(tech.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                      selectedTechniqueId === tech.id
                        ? "border-indigo-700 bg-indigo-700 font-semibold text-white"
                        : "border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563] hover:border-indigo-300 hover:text-[#111827]"
                    }`}
                  >
                    <span>{tech.name}</span>
                    <span
                      className={`text-[10px] ${
                        selectedTechniqueId === tech.id
                          ? "text-indigo-100"
                          : "text-[#6B7280]"
                      }`}
                    >
                      {tech.category}
                    </span>
                  </button>
                ))}
              </div>

              {/* Active Technique Explanation Card */}
              <div className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-5 lg:col-span-8 space-y-4">
                <div className="border-b border-[#E5E2DC] pb-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                    {activeTechnique.category}
                  </div>
                  <h4 className="mt-0.5 text-lg font-semibold text-[#111827]">
                    {activeTechnique.name}
                  </h4>
                  <div className="mt-1 font-mono text-[11px] text-[#6B7280]">
                    Implemented in: {activeTechnique.whereImplemented}
                  </div>
                </div>

                <div className="space-y-3 text-xs leading-relaxed">
                  <div>
                    <div className="font-semibold text-[#111827]">What It Means</div>
                    <p className="mt-0.5 text-[#4B5563]">{activeTechnique.meaning}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-[#111827]">Why Selected</div>
                    <p className="mt-0.5 text-[#4B5563]">{activeTechnique.whySelected}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-[#111827]">
                      Actual Prompt / Implementation Excerpt
                    </div>
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-lg border border-[#E5E2DC] bg-white p-3 font-mono text-[11px] text-[#111827]">
                      {activeTechnique.actualExcerpt}
                    </pre>
                  </div>
                  <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-2">
                    <div className="rounded-lg border border-[#E5E2DC] bg-white p-3">
                      <div className="font-semibold text-[#111827]">
                        Intended Contribution
                      </div>
                      <p className="mt-1 text-[#4B5563]">
                        {activeTechnique.intendedContribution}
                      </p>
                    </div>
                    <div className="rounded-lg border border-indigo-200 bg-white p-3">
                      <div className="font-semibold text-indigo-800">
                        Observed Experimental Evidence
                      </div>
                      <p className="mt-1 text-[#111827]">
                        {activeTechnique.observedEvidence}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* SUBSECTION 4: PROMPT EVOLUTION (r0 -> r1 -> r2 -> r3)                 */}
      {/* ===================================================================== */}
      {subsection === "evolution" && (
        <section className="space-y-6">
          {/* Clarify V vs r + Show All 8 Archived/Active Configurations */}
          <div className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">
                Naming Convention: Version (`V`) vs. Revision (`r`)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                  <strong className="text-[#111827]">`V` = Prompting Architecture (Approach)</strong>
                  <p className="mt-1 text-[#4B5563]">
                    `V1` (Zero-Shot single call), `V2` (Structured few-shot single call), and `V3` (Multi-stage pipeline with blind verification &amp; conditional adjudication).
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                  <strong className="text-[#111827]">`r` = Prompt Refinement Revision</strong>
                  <p className="mt-1 text-[#4B5563]">
                    Iterative improvements within an approach (`r0` initial baseline → `r1` ambiguity rules → `r2` frozen benchmark baseline → `r3` experimental long-context &amp; schema upgrade).
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                All 8 Archived &amp; Active Configurations in Repository
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ARCHIVED_CONFIGURATIONS.map((cfg) => (
                  <button
                    key={cfg.label}
                    type="button"
                    onClick={() => setSelectedArchiveLabel(cfg.label)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      selectedArchiveLabel === cfg.label
                        ? "border-indigo-700 bg-indigo-700 text-white"
                        : "border-[#E5E2DC] bg-[#FAF9F6] text-[#4B5563] hover:border-indigo-300"
                    }`}
                  >
                    {cfg.label}
                  </button>
                ))}
              </div>

              {(() => {
                const activeCfg =
                  ARCHIVED_CONFIGURATIONS.find(
                    (c) => c.label === selectedArchiveLabel
                  ) ?? ARCHIVED_CONFIGURATIONS[7];
                return (
                  <div className="mt-3 rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#111827]">
                        {activeCfg.label} — {activeCfg.approach}
                      </span>
                      <span className="rounded-full border border-[#E5E2DC] bg-white px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                        {activeCfg.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#4B5563]">{activeCfg.summary}</p>
                    <div className="mt-2 font-mono text-[11px] text-[#6B7280]">
                      Path: {activeCfg.folder} · Templates: {activeCfg.templateIds}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Detailed Evolution Case Studies */}
          <div className="space-y-5">
            {EVOLUTION_CASE_STUDIES.map((cs) => (
              <div
                key={cs.id}
                className="rounded-xl border border-[#E5E2DC] bg-white p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DC] pb-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                      {cs.transition}
                    </div>
                    <h4 className="mt-0.5 text-base font-semibold text-[#111827]">
                      {cs.caseName}
                    </h4>
                  </div>
                  <span className="rounded-full border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1 text-[11px] font-medium text-[#4B5563]">
                    {cs.changeCategory}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
                  <div>
                    <strong className="text-[#111827]">1. What the Previous Prompt Did</strong>
                    <p className="mt-1 leading-relaxed text-[#4B5563]">{cs.previousBehavior}</p>
                  </div>
                  <div>
                    <strong className="text-rose-800">2. What Problem Was Observed</strong>
                    <p className="mt-1 leading-relaxed text-[#4B5563]">{cs.observedProblem}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
                  <div>
                    <div className="mb-1 font-semibold text-[#6B7280]">
                      3a. Before Excerpt (Actual Prompt)
                    </div>
                    <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-3 font-mono text-[11px] text-[#4B5563]">
                      {cs.exactBeforeExcerpt}
                    </pre>
                  </div>
                  <div>
                    <div className="mb-1 font-semibold text-indigo-700">
                      3b. After Excerpt (Exact Refinement)
                    </div>
                    <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-indigo-200 bg-indigo-50/30 p-3 font-mono text-[11px] text-[#111827]">
                      {cs.exactAfterExcerpt}
                    </pre>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3 border-t border-[#E5E2DC] pt-3">
                  <div>
                    <strong className="text-[#111827]">4. Why Introduced</strong>
                    <p className="mt-1 text-[#4B5563]">{cs.whyChanged}</p>
                  </div>
                  <div>
                    <strong className="text-emerald-800">5. Recorded Retest Result</strong>
                    <p className="mt-1 text-[#4B5563]">{cs.recordedRetest}</p>
                  </div>
                  <div>
                    <strong className="text-amber-800">6. Remaining Limitation</strong>
                    <p className="mt-1 text-[#4B5563]">{cs.remainingLimitation}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Expandable Raw Iteration Log */}
          {promptIterations.length > 0 && (
            <details className="rounded-xl border border-[#E5E2DC] bg-white p-5">
              <summary className="cursor-pointer text-sm font-semibold text-[#111827] hover:text-indigo-700">
                Raw Machine-Readable Iteration Log (`data/prompt_iterations.json` · {promptIterations.length} entries)
              </summary>
              <div className="mt-4 space-y-3 border-t border-[#E5E2DC] pt-4 text-xs">
                {promptIterations.map((it) => (
                  <div
                    key={it.iterationId}
                    className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-2 font-mono font-semibold text-indigo-700">
                      <span>{it.iterationId}</span>
                      <span className="text-[#6B7280]">
                        {it.modelConfig} · {it.executionTimeMs}ms · {it.tokenUsage} tok
                      </span>
                    </div>
                    <p className="mt-2 text-[#4B5563]">
                      <strong className="text-[#111827]">Representative Outputs:</strong>{" "}
                      {it.representativeModelOutputs}
                    </p>
                    <p className="mt-1 text-[#4B5563]">
                      <strong className="text-[#111827]">Retest Summary:</strong>{" "}
                      {it.retestResults}
                    </p>
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
