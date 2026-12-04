"use client";

import { useState } from "react";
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

interface WorkflowStageMeta {
  stageNumber: number;
  label: string;
  shortTitle: string;
  purpose: string;
  technique: string;
  inputs: string;
  fileHint: string;
  conditional?: boolean;
}

const V3_WORKFLOW_STAGES: WorkflowStageMeta[] = [
  {
    stageNumber: 1,
    label: "Stage 1",
    shortTitle: "Claim Extraction",
    purpose:
      "Breaks complex user input or questions into atomic, independently verifiable propositions without duplicate paraphrases.",
    technique:
      "Task decomposition, question-to-proposition conversion & unresolved-entity tagging inside <untrusted_claim>.",
    inputs: "Raw claimInput text",
    fileHint: "01_claim_extraction.json",
  },
  {
    stageNumber: 2,
    label: "Stage 2",
    shortTitle: "Evidence Analysis",
    purpose:
      "Scans full reference sources for verbatim quotes matching entity, location, date/timeframe, quantity, and scope, plus disconfirming evidence.",
    technique:
      "Evidence-first Chain-of-Thought extraction + delimiter isolation (<reference_sources>) + disjoint entity/role guards.",
    inputs: "Extracted claims + Full sources",
    fileHint: "02_evidence_analysis.json",
  },
  {
    stageNumber: 3,
    label: "Stage 3",
    shortTitle: "Primary Verification",
    purpose:
      "Assigns primary per-claim verdict strictly from Stage 2 quotes and contextualLimitations without accessing raw internet knowledge.",
    technique:
      "Stage-isolated grounded reasoning + explicit missingInformation/requiredEvidence synthesis.",
    inputs: "Extracted claims + Stage 2 evidenceMap",
    fileHint: "03_claim_verification.json",
  },
  {
    stageNumber: 4,
    label: "Stage 4",
    shortTitle: "Blind Independent Verifier",
    purpose:
      "Challenges assumptions independently by verifying raw sources directly—never seeing Stage 2 or Stage 3 outputs.",
    technique:
      "Blind adversarial cross-checking (temperature 0.0 frozen) + entity-conflation challenge.",
    inputs: "Extracted claims + Full sources ONLY (blind to S2/S3)",
    fileHint: "04_independent_verification.json",
  },
  {
    stageNumber: 4.5,
    label: "Stage 4b",
    shortTitle: "Conditional Disagreement Reviewer",
    purpose:
      "Reconciles Stage 3 vs Stage 4 disagreements on raw sources and evaluates whether final citations genuinely entail the verdict.",
    technique:
      "Conditional adjudication + evidence-verdict alignment auditing (runs ONLY when S3 ≠ S4).",
    inputs: "Only claims where Stage 3 ≠ Stage 4 + Full sources",
    fileHint: "04b_disagreement_reviewer.json",
    conditional: true,
  },
  {
    stageNumber: 5,
    label: "Stage 5",
    shortTitle: "Report Generation & Checks",
    purpose:
      "Synthesizes executive summary and methodology note alongside deterministic verbatim citation validation and confidence rules.",
    technique:
      "Final synthesis + deterministic exact substring validation & scope-aware confidence capping.",
    inputs: "Finalized claims, verified citations & confidence scores",
    fileHint: "05_report_generation.json",
  },
];

const EVOLUTION_TIMELINE = [
  {
    revision: "V1 & V2 r0 (Initial Baseline)",
    promptFiles: "prompts/v1/, prompts/archive/v2_r0/",
    observedFailure:
      "V1 had 0% end-to-end atomic completeness on compound statements and fabricated quotes when rushed; early V2 struggled on multi-source conflicts (e2e-02).",
    changeMade:
      "Introduced structured instructions, verbatim quoting rules, and explicit handling of both supporting + contradicting passages.",
    retestOutcome:
      "V1: 100% dev atomic acc. / weak compound handling. V2 refined through r1 → r2.",
  },
  {
    revision: "V3 r1 (Initial 5-Stage Pipeline)",
    promptFiles: "prompts/archive/v3_r1/",
    observedFailure:
      "Misclassified \"did narendar modi die\" vs \"our pm is not dead\" as Contradicted by implicitly assuming \"our pm\" referred to Narendar Modi using world knowledge.",
    changeMade:
      "Added explicit entity/role ambiguity preservation from Stage 1 through Stage 4, prohibiting unstated identity assumptions for pronouns/titles.",
    retestOutcome:
      "Motivated targeted r2 refinements and Stage 4 blind perspective strengthening.",
  },
  {
    revision: "V2 r2 & V3 r2 (Frozen Academic Baseline)",
    promptFiles: "prompts/v2/, prompts/v3/",
    observedFailure:
      "Dev suite passed 6/6, controlled temp test (0.0 vs 0.3) showed 0.3 raised Stage 4b calls without helping accuracy. Later 10,000w long-context test (lc-07) revealed V3 r2 failed C3 ('Zurich office lease') by citing Geneva lease renewal as Contradicted, plus Stage 4 emitted bare arrays triggering 2 spurious Stage 4b calls.",
    changeMade:
      "V3 r2 was preserved untouched (frozen baseline); Stage 4 bare-array wrapper normalization added in code cleanly.",
    retestOutcome:
      "V3 r2: 6/6 dev (100%), 6/7 long-context baseline (failed lc-07 C3, 110,198 tokens across 7 cases). Stage 4 temp 0.0 frozen.",
  },
  {
    revision: "V3 r3 (Experimental Long-Context & Schema Upgrade)",
    promptFiles: "prompts/v3_r3/, src/lib/v3-schemas.ts",
    observedFailure:
      "First draft of r3 fixed lc-07 (2/2) & 4 unseen long docs, but regressed on dev-06 (unnamed 'our pm') and hit a 203k-char repetition loop in Stage 4; second draft still saw Stage 3/4 pair evidenceMatchesClaimScope=false with 'Contradicted' on unseen-01.",
    changeMade:
      "Added disjoint entity/location/product & source-side unnamed-title non-linking rules, logical invariant (evidenceMatchesClaimScope=false => Insufficient Evidence), Gemini OpenAPI responseSchema, and maxOutputTokens: 4096.",
    retestOutcome:
      "Targeted long-context: 3/3 PASS (lc-03, lc-06, lc-07 fixed; spurious Stage 4b eliminated on lc-03/06). Unseen 1.4k–2.6k: 4/4 PASS (8/8 verdicts). Dev regression: 6/6 PASS (retested dev-06 + unseen-01 pass cleanly). Held-out split remains un-evaluated on r3.",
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
  const [mode, setMode] = useState<"templates" | "traces" | "evolution">(
    selectedRunId ? "traces" : "templates"
  );
  const [versionFilter, setVersionFilter] = useState<
    "ALL" | "V1" | "V2" | "V3" | "V3_r3"
  >("V3");
  const [selectedStageNum, setSelectedStageNum] = useState<number>(1);

  const filteredTemplates =
    versionFilter === "ALL"
      ? templates
      : templates.filter((t) => t.version === versionFilter);

  const activeRun =
    runs.find((r) => r.runId === selectedRunId) ?? runs[0] ?? null;

  const selectedStageMeta =
    V3_WORKFLOW_STAGES.find((s) => s.stageNumber === selectedStageNum) ??
    V3_WORKFLOW_STAGES[0];

  const matchingV3Template =
    templates.find(
      (t) =>
        t.version === (versionFilter === "V3_r3" ? "V3_r3" : "V3") &&
        t.stageNumber === selectedStageNum
    ) ?? null;

  const activeRunStage4bRan = activeRun
    ? activeRun.stages.some(
        (s) =>
          s.templateId.includes("4b") ||
          s.stageName.toLowerCase().includes("disagreement")
      )
    : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#243049] pb-5">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-100">
            Prompt Workflow &amp; Academic Architecture
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Explore the 5-stage + conditional adjudication V3 architecture, inspect
            external prompt templates from{" "}
            <code className="rounded bg-[#131b2e] px-1.5 py-0.5 text-xs text-teal-300">
              /prompts
            </code>
            , examine live/historical execution traces, and review r0 → r3 evolution.
          </p>
        </div>

        <div className="flex flex-wrap rounded-md border border-[#243049] bg-[#111827] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("templates")}
            className={`rounded px-3 py-1.5 font-medium transition ${
              mode === "templates"
                ? "bg-teal-500/20 text-teal-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Architecture &amp; Templates
          </button>
          <button
            type="button"
            onClick={() => setMode("traces")}
            className={`rounded px-3 py-1.5 font-medium transition ${
              mode === "traces"
                ? "bg-teal-500/20 text-teal-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Execution Traces ({runs.length})
          </button>
          <button
            type="button"
            onClick={() => setMode("evolution")}
            className={`rounded px-3 py-1.5 font-medium transition ${
              mode === "evolution"
                ? "bg-teal-500/20 text-teal-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Prompt Evolution (r0 → r3)
          </button>
        </div>
      </div>

      {mode === "templates" && (
        <div className="space-y-5">
          {/* Interactive V3 Architecture Flow Diagram */}
          <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Interactive V3 Multi-Stage Architecture (Click any stage to inspect)
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Stage 3 evaluates only Stage 2 extracted evidence, while Stage 4 blindly re-checks raw sources. Stage 4b triggers <strong className="text-amber-300">ONLY on genuine disagreement (S3 ≠ S4)</strong>.
                </p>
              </div>
              <span className="rounded border border-[#243049] bg-[#090e1a] px-2.5 py-1 text-[11px] text-slate-400">
                Inspecting <strong className="text-teal-300">Template Blueprint</strong> (static prompt)
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              {V3_WORKFLOW_STAGES.map((st) => {
                const selected = selectedStageNum === st.stageNumber;
                return (
                  <button
                    key={st.stageNumber}
                    type="button"
                    onClick={() => setSelectedStageNum(st.stageNumber)}
                    className={`rounded-md border p-3 text-left transition ${
                      selected
                        ? "border-teal-400 bg-teal-500/15"
                        : st.conditional
                          ? "border-amber-500/35 bg-amber-500/5 hover:border-amber-400/60"
                          : "border-[#243049] bg-[#090e1a] hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          st.conditional ? "text-amber-300" : "text-teal-300"
                        }`}
                      >
                        {st.label}
                      </span>
                      {st.conditional && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200">
                          IF S3≠S4
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-100">
                      {st.shortTitle}
                    </div>
                    <div className="mt-1 text-[10px] leading-snug text-slate-400">
                      {st.inputs}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Stage Detail Card */}
            <div className="mt-4 rounded-md border border-[#243049] bg-[#090e1a] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-teal-500/15 px-2 py-0.5 font-mono font-semibold text-teal-300">
                    {selectedStageMeta.label}
                  </span>
                  <span className="text-sm font-semibold text-slate-100">
                    {selectedStageMeta.shortTitle}
                  </span>
                  {selectedStageMeta.conditional && (
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                      Conditional (runs only when Stage 3 ≠ Stage 4)
                    </span>
                  )}
                </div>
                {matchingV3Template && (
                  <span className="font-mono text-[11px] text-slate-400">
                    {matchingV3Template.version} · {matchingV3Template.id} · temp:{" "}
                    {matchingV3Template.temperature}
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <div className="font-semibold text-slate-300">Purpose</div>
                  <p className="mt-1 text-slate-400">{selectedStageMeta.purpose}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-300">Prompt Technique</div>
                  <p className="mt-1 text-slate-400">{selectedStageMeta.technique}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-300">Inputs Received</div>
                  <p className="mt-1 text-slate-400">{selectedStageMeta.inputs}</p>
                </div>
              </div>

              {matchingV3Template && (
                <details className="mt-3 rounded border border-[#1e293b] bg-[#111827] p-3">
                  <summary className="cursor-pointer font-medium text-teal-300">
                    Expand Actual System &amp; User Prompt Template ({matchingV3Template.id})
                  </summary>
                  <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div>
                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        System Prompt
                      </div>
                      <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded border border-[#1e293b] bg-[#090e1a] p-2.5 font-mono text-[11px] text-slate-300">
                        {matchingV3Template.systemPrompt}
                      </pre>
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        User Template
                      </div>
                      <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded border border-[#1e293b] bg-[#090e1a] p-2.5 font-mono text-[11px] text-slate-300">
                        {matchingV3Template.userTemplate}
                      </pre>
                    </div>
                  </div>
                </details>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-400">
                Browse Prompt Files:
              </span>
              {(["V3_r3", "V3", "V2", "V1", "ALL"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVersionFilter(v)}
                  className={`rounded border px-3 py-1 text-xs font-medium ${
                    versionFilter === v
                      ? "border-teal-400 bg-teal-500/15 text-teal-200"
                      : "border-[#243049] bg-[#111827] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {v === "V3_r3"
                    ? "V3 r3 (Exp.)"
                    : v === "V3"
                      ? "V3 (r2 Frozen)"
                      : v}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500">
              Showing {filteredTemplates.length} external JSON template(s)
            </span>
          </div>

          <div className="space-y-4">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-lg border border-[#243049] bg-[#111827] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-teal-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-teal-300">
                      {tpl.version}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {tpl.stage} — {tpl.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-slate-400">
                    <span>id: {tpl.id}</span>
                    <span>temp: {tpl.temperature}</span>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-slate-400">
                  {tpl.description}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      System Prompt
                    </div>
                    <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-[#1e293b] bg-[#090e1a] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                      {tpl.systemPrompt}
                    </pre>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      User Prompt Template
                    </div>
                    <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-[#1e293b] bg-[#090e1a] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                      {tpl.userTemplate}
                    </pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === "traces" && (
        <div className="space-y-4">
          {runs.length === 0 ? (
            <div className="rounded-lg border border-[#243049] bg-[#111827] p-6 text-sm text-slate-400">
              No verification runs recorded yet. Run a verification in{" "}
              <strong className="text-slate-200">Verify Claims</strong> to
              inspect actual stage prompts and generated outputs.
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-[#243049] bg-[#111827] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Inspecting Actual Execution Trace
                    </label>
                    <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-medium text-teal-300">
                      LIVE / SAVED RUN DATA
                    </span>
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
                      className="rounded border border-[#243049] bg-[#131b2e] px-2.5 py-1 text-xs text-teal-300 hover:border-teal-500/40"
                    >
                      Download Complete Trace (JSON)
                    </button>
                  )}
                </div>
                <select
                  value={activeRun?.runId ?? ""}
                  onChange={(e) => onSelectRunId(e.target.value)}
                  className="mt-2 w-full rounded border border-[#243049] bg-[#090e1a] p-2 text-xs text-slate-200 focus:border-teal-500 focus:outline-none"
                >
                  {runs.map((r) => {
                    const tag = sessionRunIds.has(r.runId)
                      ? "LIVE SESSION"
                      : "HISTORICAL";
                    return (
                      <option key={r.runId} value={r.runId}>
                        [{tag}] [{r.version}]{" "}
                        {new Date(r.createdAt).toLocaleString()} —{" "}
                        {r.claimInput.slice(0, 75)}
                      </option>
                    );
                  })}
                </select>
              </div>

              {activeRun && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-[#243049] bg-[#111827] p-4 text-xs text-slate-300">
                    <div className="flex flex-wrap items-center gap-4">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          sessionRunIds.has(activeRun.runId)
                            ? "bg-teal-500/20 text-teal-300"
                            : "bg-slate-700/40 text-slate-400"
                        }`}
                      >
                        {sessionRunIds.has(activeRun.runId)
                          ? "LIVE SESSION"
                          : "HISTORICAL RECORD"}
                      </span>
                      <span>
                        <strong>Version:</strong> {activeRun.version}
                      </span>
                      <span>
                        <strong>Model:</strong> {activeRun.modelConfig.model}
                      </span>
                      <span>
                        <strong>Model Calls / Stages:</strong>{" "}
                        {activeRun.stages.length}
                      </span>
                      {(activeRun.version === "V3" ||
                        activeRun.version === "V3_r3") && (
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            activeRunStage4bRan
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {activeRunStage4bRan
                            ? `Stage 4b TRIGGERED (${activeRun.metrics.disagreementCount} disagreement)`
                            : "Stage 4b SKIPPED (S3 & S4 agreed)"}
                        </span>
                      )}
                      <span>
                        <strong>Total Latency:</strong>{" "}
                        {activeRun.metrics.totalLatencyMs}ms
                      </span>
                      <span>
                        <strong>Tokens:</strong>{" "}
                        {activeRun.metrics.totalInputTokens} in /{" "}
                        {activeRun.metrics.totalOutputTokens} out
                      </span>
                    </div>
                  </div>

                  {activeRun.stages.map((stage, idx) => {
                    const meta = V3_WORKFLOW_STAGES.find((m) =>
                      stage.stageName.toLowerCase().includes(m.shortTitle.toLowerCase()) ||
                      stage.templateId.includes(
                        m.stageNumber === 4.5
                          ? "4b"
                          : `stage-${m.stageNumber}`
                      )
                    );
                    return (
                      <div
                        key={`${stage.stageId}-${idx}`}
                        className="rounded-lg border border-[#243049] bg-[#111827] p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-teal-300">
                              {stage.stageName}
                            </h3>
                            <span className="rounded bg-[#1e293b] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                              {stage.templateId}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                            <span>temp: {stage.temperature}</span>
                            <span>{stage.latencyMs}ms</span>
                            <span>
                              {stage.inputTokens}+{stage.outputTokens} tok
                            </span>
                          </div>
                        </div>

                        {meta && (
                          <div className="mt-2.5 grid grid-cols-1 gap-2 rounded border border-[#1e293b] bg-[#090e1a] p-2.5 text-[11px] text-slate-400 md:grid-cols-2">
                            <div>
                              <strong className="text-slate-300">Purpose:</strong>{" "}
                              {meta.purpose}
                            </div>
                            <div>
                              <strong className="text-slate-300">Technique:</strong>{" "}
                              {meta.technique}
                            </div>
                          </div>
                        )}

                        <details className="mt-3 rounded border border-[#1e293b] bg-[#090e1a] p-2.5 text-xs">
                          <summary className="cursor-pointer font-medium text-slate-400 hover:text-slate-200">
                            View System Prompt ({stage.templateId})
                          </summary>
                          <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-300">
                            {stage.systemPrompt}
                          </pre>
                        </details>

                        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                          <div>
                            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Rendered User Prompt (Actual Inputs)
                            </div>
                            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded border border-[#1e293b] bg-[#090e1a] p-3 font-mono text-[11px] text-slate-300">
                              {stage.renderedUserPrompt}
                            </pre>
                          </div>
                          <div>
                            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Raw Model Output
                            </div>
                            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded border border-[#1e293b] bg-[#090e1a] p-3 font-mono text-[11px] text-emerald-200/90">
                              {stage.rawOutput}
                            </pre>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {mode === "evolution" && (
        <div className="space-y-5">
          <div className="rounded-lg border border-[#243049] bg-[#111827] p-5">
            <h3 className="text-sm font-semibold text-slate-100">
              Empirical Prompt Engineering Evolution (V1–V3 · r0 → r1 → r2 → r3)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Summary of actual observed prompt failures, architectural refinements, and measured retest outcomes from archived prompt versions and logged runs. All earlier prompt revisions remain preserved in <code className="text-teal-300">/prompts/archive/</code>.
            </p>

            <div className="mt-4 space-y-3">
              {EVOLUTION_TIMELINE.map((item) => (
                <div
                  key={item.revision}
                  className="rounded-md border border-[#243049] bg-[#090e1a] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-2">
                    <span className="font-semibold text-teal-300">
                      {item.revision}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {item.promptFiles}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <div className="font-semibold text-rose-300">
                        Observed Failure
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-300">
                        {item.observedFailure}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-200">
                        Before → After Refinement
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-400">
                        {item.changeMade}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-emerald-300">
                        Recorded Retest Result
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-300">
                        {item.retestOutcome}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {promptIterations.length > 0 && (
            <details className="rounded-lg border border-[#243049] bg-[#111827] p-5">
              <summary className="cursor-pointer text-sm font-semibold text-slate-200 hover:text-teal-300">
                Recorded Iteration Ledger Entries ({promptIterations.length} Saved Records)
              </summary>
              <div className="mt-4 space-y-3">
                {promptIterations.map((it) => (
                  <div
                    key={it.iterationId}
                    className="rounded border border-[#1e293b] bg-[#090e1a] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-1.5">
                      <span className="font-mono font-semibold text-teal-300">
                        {it.iterationId} ({it.savedPromptVersion})
                      </span>
                      <span className="text-slate-500">
                        {it.modelConfig} · {it.executionTimeMs}ms · {it.tokenUsage} tok
                      </span>
                    </div>
                    <p className="mt-2 text-slate-300">
                      <strong>Observed Failure:</strong> {it.observedFailure}
                    </p>
                    <p className="mt-1 text-slate-400">
                      <strong>Prompt Change:</strong> {it.changesIntroduced}
                    </p>
                    <p className="mt-1 text-teal-200">
                      <strong>Retest:</strong> {it.retestResults}
                    </p>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
