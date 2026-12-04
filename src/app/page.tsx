"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EvaluationSection } from "@/components/EvaluationSection";
import { OverviewSection } from "@/components/OverviewSection";
import { PromptWorkflowSection } from "@/components/PromptWorkflowSection";
import { VerifyClaimsSection } from "@/components/VerifyClaimsSection";
import type {
  AppValidationResult,
  EvalCase,
  EvalRunResult,
  PromptIterationEntry,
  PromptTemplate,
  PromptVersion,
  ReferenceSource,
  VerificationRun,
} from "@/lib/types";

type NavTab = "overview" | "verify" | "workflow" | "evaluation";

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "verify", label: "Verify Claims" },
  { id: "workflow", label: "Prompt Workflow" },
  { id: "evaluation", label: "Evaluation" },
];

const SESSION_RUNS_KEY = "truthlens_session_runs_v1";
const SESSION_RESULTS_KEY = "truthlens_session_latest_results_v1";
const MAX_STORED_SESSION_RUNS = 15;

export interface VerifyDraftState {
  claimInput: string;
  sources: ReferenceSource[];
  version: PromptVersion | "ALL";
}

function safeReadSessionJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function TruthLensApp() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [modelName, setModelName] = useState<string>("");
  const [readOnlyProduction, setReadOnlyProduction] = useState<boolean>(false);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);

  // Historical persisted runs from server (read-only JSON in production, data/runs.json in local dev)
  const [historicalRuns, setHistoricalRuns] = useState<VerificationRun[]>([]);
  // Live current-session runs kept in React state + sessionStorage across tab switches
  const [sessionRuns, setSessionRuns] = useState<VerificationRun[]>([]);
  const [latestVerifyResults, setLatestVerifyResults] = useState<
    VerificationRun[]
  >([]);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [verifyDraft, setVerifyDraft] = useState<VerifyDraftState>({
    claimInput: "",
    sources: [
      {
        id: "S1",
        title: "Reference Source 1",
        type: "text",
        content: "",
        charCount: 0,
      },
    ],
    version: "V3",
  });

  const [evalRuns, setEvalRuns] = useState<EvalRunResult[]>([]);
  const [appValidationResults, setAppValidationResults] = useState<
    AppValidationResult[]
  >([]);
  const [benchmarkCases, setBenchmarkCases] = useState<EvalCase[]>([]);
  const [promptIterations, setPromptIterations] = useState<
    PromptIterationEntry[]
  >([]);
  const [temperatureExperiment, setTemperatureExperiment] = useState<unknown[]>(
    []
  );
  const [longContextExperiments, setLongContextExperiments] = useState<{
    baselineResults: unknown[];
    r3TargetedComparisons: unknown[];
    r3UnseenResults: unknown[];
    r3DevRegression: unknown[];
  }>({
    baselineResults: [],
    r3TargetedComparisons: [],
    r3UnseenResults: [],
    r3DevRegression: [],
  });
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const persistSessionRuns = useCallback((runs: VerificationRun[], latest: VerificationRun[]) => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        SESSION_RUNS_KEY,
        JSON.stringify(runs.slice(0, MAX_STORED_SESSION_RUNS))
      );
      window.sessionStorage.setItem(
        SESSION_RESULTS_KEY,
        JSON.stringify(latest)
      );
      setStorageWarning(null);
    } catch {
      // Handle browser QuotaExceededError gracefully: trim stored history while keeping React state intact
      try {
        window.sessionStorage.setItem(
          SESSION_RUNS_KEY,
          JSON.stringify(runs.slice(0, 3))
        );
        window.sessionStorage.setItem(
          SESSION_RESULTS_KEY,
          JSON.stringify(latest.slice(0, 3))
        );
        setStorageWarning(
          "Browser session storage reached capacity; older session traces were trimmed from browser storage (download JSON reports to keep full logs)."
        );
      } catch {
        setStorageWarning(
          "Browser session storage is unavailable or full; current-session runs remain in page memory until reload. Download JSON reports to save them."
        );
      }
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [healthRes, promptsRes, runsRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/prompts"),
        fetch("/api/runs"),
      ]);
      if (healthRes.ok) {
        const h = await healthRes.json();
        setApiConfigured(Boolean(h.configured));
        setModelName(h.model || "");
        setReadOnlyProduction(Boolean(h.readOnlyProduction));
      }
      if (promptsRes.ok) {
        const p = await promptsRes.json();
        setTemplates(p.prompts ?? []);
      }
      if (runsRes.ok) {
        const r = await runsRes.json();
        setHistoricalRuns(r.verificationRuns ?? []);
        setEvalRuns(r.evalRuns ?? []);
        setAppValidationResults(r.appValidationResults ?? []);
        setBenchmarkCases(r.benchmarkCases ?? []);
        setPromptIterations(r.promptIterations ?? []);
        setTemperatureExperiment(r.temperatureExperiment ?? []);
        if (r.longContextExperiments) {
          setLongContextExperiments(r.longContextExperiments);
        }
        if (typeof r.readOnlyProduction === "boolean") {
          setReadOnlyProduction(r.readOnlyProduction);
        }
      }
    } catch {
      // Handled gracefully in UI
    }
  }, []);

  useEffect(() => {
    const savedSession = safeReadSessionJson<VerificationRun[]>(
      SESSION_RUNS_KEY,
      []
    );
    const savedLatest = safeReadSessionJson<VerificationRun[]>(
      SESSION_RESULTS_KEY,
      []
    );
    if (savedSession.length > 0) setSessionRuns(savedSession);
    if (savedLatest.length > 0) setLatestVerifyResults(savedLatest);
    loadData();
  }, [loadData]);

  // Merge live session runs ahead of historical runs without duplicating runIds
  const sessionRunIds = useMemo(
    () => new Set(sessionRuns.map((r) => r.runId)),
    [sessionRuns]
  );

  const combinedRuns = useMemo(() => {
    const dedupedHistorical = historicalRuns.filter(
      (r) => !sessionRunIds.has(r.runId)
    );
    return [...sessionRuns, ...dedupedHistorical];
  }, [sessionRuns, historicalRuns, sessionRunIds]);

  function handleClearLatestResults() {
    setLatestVerifyResults([]);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(SESSION_RESULTS_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  function handleRunCompleted(newRuns: VerificationRun[]) {
    if (newRuns.length === 0) return;
    setLatestVerifyResults(newRuns);
    const updatedSession = [
      ...newRuns,
      ...sessionRuns.filter(
        (existing) => !newRuns.some((nr) => nr.runId === existing.runId)
      ),
    ];
    setSessionRuns(updatedSession);
    persistSessionRuns(updatedSession, newRuns);
    if (!readOnlyProduction) {
      loadData();
    }
  }

  function handleAppendLatestResult(run: VerificationRun) {
    setLatestVerifyResults((prev) => {
      const nextLatest = [...prev.filter((r) => r.runId !== run.runId), run];
      setSessionRuns((prevSess) => {
        const nextSess = [
          run,
          ...prevSess.filter((existing) => existing.runId !== run.runId),
        ];
        persistSessionRuns(nextSess, nextLatest);
        return nextSess;
      });
      return nextLatest;
    });
    if (!readOnlyProduction) {
      loadData();
    }
  }

  function handleClearSession() {
    setSessionRuns([]);
    setLatestVerifyResults([]);
    setStorageWarning(null);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(SESSION_RUNS_KEY);
        window.sessionStorage.removeItem(SESSION_RESULTS_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  function handleInspectRunInWorkflow(runId: string) {
    setSelectedRunId(runId);
    setActiveTab("workflow");
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111827]">
      {/* Minimal Editorial Top Header */}
      <header className="sticky top-0 z-20 border-b border-[#E5E2DC] bg-[#FAF9F6]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700 text-xs font-semibold tracking-wider text-white">
              TL
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#111827]">
                TruthLens
              </h1>
              <p className="text-[11px] text-[#6B7280]">
                Prompt Engineering Fact-Checking Workbench
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E2DC] bg-white p-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                  activeTab === item.id
                    ? "bg-indigo-700 text-white"
                    : "text-[#4B5563] hover:bg-[#F3F1EC] hover:text-[#111827]"
                }`}
              >
                {item.label}
                {item.id === "verify" && sessionRuns.length > 0 && (
                  <span
                    className={`ml-1.5 rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                      activeTab === item.id
                        ? "bg-white/20 text-white"
                        : "bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    {sessionRuns.length}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {readOnlyProduction && (
              <span className="rounded-full border border-[#E5E2DC] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
                Session Storage Mode
              </span>
            )}
            <div className="flex items-center gap-1.5 text-[#4B5563]">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  apiConfigured
                    ? "bg-emerald-600"
                    : apiConfigured === false
                      ? "bg-amber-600"
                      : "bg-stone-400"
                }`}
              />
              <span>
                {apiConfigured
                  ? modelName || "Connected"
                  : apiConfigured === false
                    ? "API Key Missing"
                    : "Checking..."}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        {storageWarning && (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            {storageWarning}
          </div>
        )}

        {activeTab === "overview" && (
          <OverviewSection
            verificationRuns={combinedRuns}
            sessionRunIds={sessionRunIds}
            evalRuns={evalRuns}
            apiConfigured={apiConfigured}
            modelName={modelName}
            readOnlyProduction={readOnlyProduction}
            onClearSession={handleClearSession}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === "verify" && (
          <VerifyClaimsSection
            draft={verifyDraft}
            onDraftChange={setVerifyDraft}
            results={latestVerifyResults}
            onClearResults={handleClearLatestResults}
            onAppendResult={handleAppendLatestResult}
            onRunCompleted={handleRunCompleted}
            onInspectRunInWorkflow={handleInspectRunInWorkflow}
          />
        )}

        {activeTab === "workflow" && (
          <PromptWorkflowSection
            templates={templates}
            runs={combinedRuns}
            sessionRunIds={sessionRunIds}
            selectedRunId={selectedRunId}
            onSelectRunId={setSelectedRunId}
            promptIterations={promptIterations}
          />
        )}

        {activeTab === "evaluation" && (
          <EvaluationSection
            evalRuns={evalRuns}
            benchmarkCases={benchmarkCases}
            appValidationResults={appValidationResults}
            promptIterations={promptIterations}
            temperatureExperiment={temperatureExperiment}
            longContextExperiments={longContextExperiments}
            readOnlyProduction={readOnlyProduction}
            onAppValidationCompleted={(results) =>
              setAppValidationResults(results)
            }
            onEvalCompleted={loadData}
            onInspectRunInWorkflow={handleInspectRunInWorkflow}
          />
        )}
      </main>

      <footer className="mx-auto max-w-6xl border-t border-[#E5E2DC] px-5 py-6 text-xs text-[#6B7280] sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            TruthLens · Evidence-grounded verification strictly from user-supplied documents (no web retrieval, no database).
          </span>
          <span>
            Human oversight required · Verbatim citation match confirms text quoting, not source truth.
          </span>
        </div>
      </footer>
    </div>
  );
}
