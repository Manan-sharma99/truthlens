import fs from "node:fs";
import path from "node:path";
import { isReadOnlyProduction } from "./runtime.ts";
import type {
  AppValidationResult,
  EvalCase,
  EvalRunResult,
  PromptIterationEntry,
  VerificationRun,
} from "./types.ts";

const DATA_DIR = path.join(process.cwd(), "data");
const EXPORTS_DIR = path.join(process.cwd(), "exports");
const RUNS_FILE = path.join(DATA_DIR, "runs.json");
const PUBLIC_RECORDS_FILE = path.join(DATA_DIR, "public_academic_records.json");
const EVAL_BENCHMARK_FILE = path.join(DATA_DIR, "eval_benchmark.json");
const ITERATIONS_FILE = path.join(DATA_DIR, "prompt_iterations.json");
const TEMP_EXPERIMENT_FILE = path.join(EXPORTS_DIR, "temperature_experiment.json");

interface PersistedStore {
  verificationRuns: VerificationRun[];
  evalRuns: EvalRunResult[];
  appValidationResults: AppValidationResult[];
}

function readStoreFile(filePath: string): PersistedStore {
  if (!fs.existsSync(filePath)) {
    return {
      verificationRuns: [],
      evalRuns: [],
      appValidationResults: [],
    };
  }
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      verificationRuns: Array.isArray(parsed.verificationRuns)
        ? parsed.verificationRuns
        : [],
      evalRuns: Array.isArray(parsed.evalRuns) ? parsed.evalRuns : [],
      appValidationResults: Array.isArray(parsed.appValidationResults)
        ? parsed.appValidationResults
        : [],
    };
  } catch {
    return {
      verificationRuns: [],
      evalRuns: [],
      appValidationResults: [],
    };
  }
}

function ensureStore(): PersistedStore {
  // In read-only production (e.g. Vercel), never write to disk; read privacy-reviewed records only
  if (isReadOnlyProduction()) {
    if (fs.existsSync(PUBLIC_RECORDS_FILE)) {
      return readStoreFile(PUBLIC_RECORDS_FILE);
    }
    return readStoreFile(RUNS_FILE);
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(RUNS_FILE)) {
    const empty: PersistedStore = {
      verificationRuns: [],
      evalRuns: [],
      appValidationResults: [],
    };
    fs.writeFileSync(RUNS_FILE, JSON.stringify(empty, null, 2), "utf-8");
    return empty;
  }
  return readStoreFile(RUNS_FILE);
}

function writeStore(store: PersistedStore): void {
  if (isReadOnlyProduction()) {
    return;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(RUNS_FILE, JSON.stringify(store, null, 2), "utf-8");
}

export function saveVerificationRun(run: VerificationRun): void {
  if (isReadOnlyProduction()) return;
  const store = ensureStore();
  store.verificationRuns.unshift(run);
  store.verificationRuns = store.verificationRuns.slice(0, 150);
  writeStore(store);
}

export function saveEvalRun(evalRun: EvalRunResult): void {
  if (isReadOnlyProduction()) return;
  const store = ensureStore();
  const idx = store.evalRuns.findIndex((e) => e.evalId === evalRun.evalId);
  if (idx >= 0) {
    store.evalRuns[idx] = evalRun;
  } else {
    store.evalRuns.unshift(evalRun);
  }
  store.evalRuns = store.evalRuns.slice(0, 50);
  writeStore(store);
}

export function saveAppValidationResults(
  results: AppValidationResult[]
): void {
  if (isReadOnlyProduction()) return;
  const store = ensureStore();
  store.appValidationResults = results;
  writeStore(store);
}

export function getPersistedData(): PersistedStore {
  return ensureStore();
}

export function clearPersistedData(): void {
  if (isReadOnlyProduction()) return;
  writeStore({
    verificationRuns: [],
    evalRuns: [],
    appValidationResults: [],
  });
}

export function loadEvalBenchmark(): EvalCase[] {
  if (!fs.existsSync(EVAL_BENCHMARK_FILE)) {
    return [];
  }
  const raw = fs.readFileSync(EVAL_BENCHMARK_FILE, "utf-8");
  return JSON.parse(raw) as EvalCase[];
}

export function loadPromptIterations(): PromptIterationEntry[] {
  if (!fs.existsSync(ITERATIONS_FILE)) {
    return [];
  }
  const raw = fs.readFileSync(ITERATIONS_FILE, "utf-8");
  return JSON.parse(raw) as PromptIterationEntry[];
}

export function loadTemperatureExperiment(): unknown[] {
  if (!fs.existsSync(TEMP_EXPERIMENT_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(TEMP_EXPERIMENT_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePromptIteration(entry: PromptIterationEntry): void {
  if (isReadOnlyProduction()) return;
  const list = loadPromptIterations();
  const idx = list.findIndex((i) => i.iterationId === entry.iterationId);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.push(entry);
  }
  fs.writeFileSync(ITERATIONS_FILE, JSON.stringify(list, null, 2), "utf-8");
}

/**
 * Finds the most recent partial eval run for the given version and splitFilter.
 * Used to support incremental resume: skip already-completed cases.
 */
export function loadLatestPartialEvalRun(
  version: string,
  splitFilter: string
): EvalRunResult | undefined {
  const store = ensureStore();
  const matching = store.evalRuns.filter(
    (e) =>
      e.version === version &&
      e.splitFilter === splitFilter &&
      Boolean(e.partial)
  );
  if (matching.length === 0) return undefined;
  matching.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return matching[0];
}

function safeReadJsonArray(filePath: string): unknown[] {
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadLongContextExperiments(): {
  baselineResults: unknown[];
  r3TargetedComparisons: unknown[];
  r3UnseenResults: unknown[];
  r3DevRegression: unknown[];
} {
  const compPath = path.join(EXPORTS_DIR, "long_context_r3_comparison.json");
  let r3TargetedComparisons: unknown[] = [];
  if (fs.existsSync(compPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(compPath, "utf-8")) as {
        comparisons?: unknown[];
      };
      if (Array.isArray(parsed.comparisons)) {
        r3TargetedComparisons = parsed.comparisons;
      }
    } catch {
      r3TargetedComparisons = [];
    }
  }
  return {
    baselineResults: safeReadJsonArray(
      path.join(EXPORTS_DIR, "long_context_results.json")
    ),
    r3TargetedComparisons,
    r3UnseenResults: safeReadJsonArray(
      path.join(EXPORTS_DIR, "long_context_r3_unseen.json")
    ),
    r3DevRegression: safeReadJsonArray(
      path.join(EXPORTS_DIR, "dev_r3_regression.json")
    ),
  };
}
