# TruthLens

**TruthLens** is an evidence-grounded, prompt-engineered fact-checking workbench built with Next.js, TypeScript, Tailwind CSS, and the Google Gemini API. Rather than relying on free-form LLM memory or internet retrieval, TruthLens evaluates claims strictly against user-supplied reference material (pasted text, `.txt` files, or `.pdf` documents up to `100,000` characters) through an auditable verification workflow with blind independent cross-checking, verbatim citation validation, and systematic versioned benchmarking.

- **Live Deployed Demo (Vercel):** [`https://truthlens-mauve-seven.vercel.app/`](https://truthlens-mauve-seven.vercel.app/)
- **Source Repository:** [`https://github.com/Manan-sharma99/truthlens`](https://github.com/Manan-sharma99/truthlens)

---

## Table of Contents

1. [Project Overview & Problem Statement](#project-overview--problem-statement)
2. [Project Objectives](#project-objectives)
3. [Key Features](#key-features)
4. [System Architecture](#system-architecture)
5. [Prompt Engineering Architecture (V1, V2, V3, V3_r3)](#prompt-engineering-architecture-v1-v2-v3-v3_r3)
6. [Prompt Iteration History (r0 → r1 → r2 → r3)](#prompt-iteration-history-r0--r1--r2--r3)
7. [Technology Stack](#technology-stack)
8. [Repository Structure & Academic Evidence](#repository-structure--academic-evidence)
9. [How to Start & Test the Project](#how-to-start--test-the-project)
10. [API Configuration](#api-configuration)
11. [Actual Experimental Results](#actual-experimental-results)
12. [Controlled Temperature Experiment (Stage 4)](#controlled-temperature-experiment-stage-4)
13. [Long-Document & V3_r3 Generalisation Experiments](#long-document--v3_r3-generalisation-experiments)
14. [Testing Methodology](#testing-methodology)
15. [Responsible AI & Current Limitations](#responsible-ai--current-limitations)
16. [Future Scope](#future-scope)
17. [Team Contributions](#team-contributions)

---

## Project Overview & Problem Statement

Large Language Models frequently fabricate citations, conflate distinct entities/locations in long documents, collapse conflicting sources into binary verdicts, or treat ambiguous statements (such as unnamed role titles or missing dates) as authoritative contradictions. Single-pass zero-shot prompting lacks intermediate verification checkpoints, making reasoning failures hard to inspect.

TruthLens treats **Prompt Engineering as the primary system layer**—externalizing versioned JSON prompt templates cleanly away from application code, isolating untrusted user inputs with delimiter tags, validating every cited quote verbatim against source text, and pairing grounded primary verification with a **blind independent verifier** and **conditional disagreement adjudicator**.

---

## Project Objectives

- **Evidence-Only Grounding:** Classify every extracted factual proposition strictly against supplied reference sources into `Supported`, `Contradicted`, `Insufficient Evidence`, or `Conflicting Evidence`.
- **Comparative Prompt Engineering:** Benchmark zero-shot single-pass (`V1`), structured few-shot single-pass (`V2`), and multi-stage verification (`V3` frozen `r2` baseline and experimental `V3_r3` long-context refinement).
- **Genuine Secondary Independence:** Ensure Stage 4 verifies claims against raw sources **without** seeing Stage 2 or Stage 3 outputs, invoking Stage 4b adjudication only when verdicts disagree.
- **Qualitative, Non-Inflated Confidence:** Derive verdict confidence (`High`, `Medium`, `Low`) deterministically from evidence sufficiency, verbatim citation validity, scope alignment (`evidenceMatchesClaimScope`), and verifier agreement—explicitly separating *verdict confidence* from *factual truth confidence*.
- **Faculty-Ready Demonstration & Reproducibility:** Provide 1-click synthetic demo presets, interactive workflow visualization, preserved archived prompts (`r0`, `r1`, `r2`, `r3`), and CSV/JSON exports without requiring an external database.

---

## Key Features

- **Four-Section Self-Explanatory Workbench UI:**
  - **Overview:** Project introduction, problem statement, system architecture flow, tech stack, prompt techniques summary, historical + session statistics, and a Responsible AI & System Limitations disclosure panel.
  - **Verify Claims (Demonstration Mode):** **8 ready-to-use 1-click presets** (Basic Factual, Compound Claim, Conflicting Sources, Ambiguous Identity, Insufficient Evidence, Numerical Discrepancy, Prompt Injection, and ~1,150w Long Document), `.pdf` / `.txt` upload + direct source text (up to `100,000` chars with live char/word/token counter and no silent truncation), single-version or `Compare V1–V3` runs preserving partial results, side-by-side comparison matrix, and JSON/Markdown report downloads.
  - **Prompt Workflow:** Interactive 6-stage V3 architecture diagram (distinguishing conditional Stage 4b `IF S3≠S4`), external JSON template browser (`V1`, `V2`, `V3 r2`, `V3_r3`), live/historical stage-by-stage execution trace inspector, and an academic `r0 → r3` evolution timeline.
  - **Evaluation:** Concise summaries of V1–V3 historical benchmarks, controlled Stage 4 temperature study, long-document (`467w`–`10,038w`) + `V3_r3` regression experiments, deterministic application validation suite (`4/4` tests), plus expandable full tables and CSV/JSON exports.
- **Serverless Split Stage Execution (`/api/verify/v3-step`):** Executes each V3 stage as an individual serverless request on Vercel so multi-stage runs stay well within 60-second function duration limits and retry cleanly on transient `429`/`503` responses.
- **Schema Reliability & Safety:** [`src/lib/v3-schemas.ts`](src/lib/v3-schemas.ts) enforces OpenAPI `responseSchema` for `V3_r3`, normalizes valid bare-array Stage 4 wrappers, throws explicit HTTP `502` [`SchemaValidationError`](src/lib/llm.ts) instead of silently coercing malformed responses, and caps generation with `maxOutputTokens: 4096`.
- **Prompt Injection & Verbatim Citation Guards:** [`src/lib/injection-guard.ts`](src/lib/injection-guard.ts) neutralizes closing delimiter tags inside `<untrusted_claim>` and `<reference_source>`, and [`src/lib/citation-validator.ts`](src/lib/citation-validator.ts) verifies exact quoted substrings against supplied sources.

---

## System Architecture

```mermaid
flowchart TD
    UI["TruthLens Web UI (Overview / Verify Claims / Prompt Workflow / Evaluation)"] --> ParseAPI["POST /api/parse-source (Full TXT & PDF Extraction)"]
    UI --> VerifyAPI["POST /api/verify (V1 / V2 / Compare Batch)"]
    UI --> StepAPI["POST /api/verify/v3-step (Stage-by-Stage V3 & V3_r3 on Vercel)"]
    UI --> AppValAPI["POST /api/app-validation (4 Deterministic Guard Tests)"]

    VerifyAPI --> Validate["Input Bounds (<=100k chars, no silent truncation) & Injection Guard"]
    StepAPI --> Validate

    Validate --> VersionRouter{"Prompt Version"}
    VersionRouter -- "V1 / V2" --> SinglePass["Single-Pass (v1-verify / v2-verify-r2)"]
    VersionRouter -- "V3 (r2) / V3_r3" --> S1["Stage 1: Atomic Claim Extraction & Unresolved Entities"]

    S1 --> S2["Stage 2: Entity/Scope-Matched Evidence & Identity Analysis"]
    S2 --> S3["Stage 3: Grounded Verification (Stage 2 Only)"]
    S1 --> S4["Stage 4: Blind Independent Verifier (Claims + Sources Only)"]

    S3 --> Compare{"Stage 3 == Stage 4?"}
    S4 --> Compare

    Compare -- "Disagree" --> S4b["Stage 4b: Conditional Disagreement Reviewer"]
    Compare -- "Agree" --> CitVal["Deterministic Substring Citation Validator"]
    S4b --> CitVal

    CitVal --> Conf["Scope-Aware Qualitative Confidence Engine"]
    SinglePass --> CitVal
    Conf --> S5["Stage 5: Neutral Report Generation (Strict Schema Validation)"]
    S5 --> Persist["Local JSON (data/runs.json) OR Production SessionStorage + Read-Only Archives"]
    Conf --> Persist
```

---

## Prompt Engineering Architecture (V1, V2, V3, V3_r3)

All prompt templates are externalized as JSON under [`prompts/`](prompts/):

| Version | Active Template ID(s) | Temperature(s) | Design Summary |
| :--- | :--- | :--- | :--- |
| **V1 (Baseline)** | [`v1-verify`](prompts/v1/verify.json) (`r0` frozen) | `0.2` | Minimal zero-shot single-pass verification baseline. |
| **V2 (Structured + Few-Shot)** | [`v2-verify-r2`](prompts/v2/verify.json) (`r2` frozen) | `0.1` | Delimiter-isolated single-pass prompt with entity/date/quantity rules, ambiguity guards, conflict preservation, `missingInformation`/`requiredEvidence`, and 3 generalizable few-shot examples. |
| **V3 (r2 Frozen Baseline)** | [`v3-stage-1-r2`](prompts/v3/01_claim_extraction.json) .. [`v3-stage-5-r2`](prompts/v3/05_report_generation.json), [`v3-stage-4b`](prompts/v3/04b_disagreement_reviewer.json) | S1: `0.0`, S2: `0.0`, S3: `0.1`, S4: `0.0`, S4b: `0.0`, S5: `0.1` | 5-stage decomposition + blind Stage 4 verification + conditional Stage 4b adjudication + neutral synthesis; frozen baseline from historical study. |
| **V3_r3 (Experimental Upgrade)** | [`v3-stage-1-r3`](prompts/v3_r3/01_claim_extraction.json) .. [`v3-stage-5-r3`](prompts/v3_r3/05_report_generation.json), [`v3-stage-4b-r3`](prompts/v3_r3/04b_disagreement_reviewer.json) | S1: `0.0`, S2: `0.0`, S3: `0.1`, S4: `0.0`, S4b: `0.0`, S5: `0.1` | Adds Gemini OpenAPI `responseSchema`, disjoint entity/location/product non-conflation, source-side unnamed title/pronoun non-linking rules, `evidenceMatchesClaimScope` logical invariant, and non-redundant claim splitting. |

### V3 / V3_r3 Multi-Stage Breakdown
1. **Stage 1 (`01_claim_extraction.json`):** Decomposes compound inputs into distinct atomic factual propositions without duplicate paraphrases, converts questions without losing `originalSpan`, and logs `unresolvedClaimEntities`.
2. **Stage 2 (`02_evidence_analysis.json`):** Extracts verbatim quotes with stances (`supports | contradicts | ambiguous`), captures `disconfirmingEvidence` (same matched target only in `r3`) and `contextualLimitations`, and resolves entities/titles conservatively.
3. **Stage 3 (`03_claim_verification.json`):** Evaluates claims exclusively from Stage 2 evidence, forcing `Insufficient Evidence` whenever targets/titles are unlinked or unresolved, preserving `Conflicting Evidence` on genuine disputes, and supplying `missingInformation` + `requiredEvidence`.
4. **Stage 4 (`04_independent_verification.json`):** Blind independent verifier that inspects claims and raw `<reference_sources>` **only** (never seeing Stage 2 or Stage 3), challenging entity conflation and unsupported world-knowledge leaps.
5. **Stage 4b (`04b_disagreement_reviewer.json`):** Conditional adjudicator executed **only** when Stage 3 and Stage 4 verdicts differ; checks `evidenceSupportsVerdict` and scope alignment on raw sources.
6. **Stage 5 (`05_report_generation.json`):** Produces a concise, non-inflated summary and methodology note paired with deterministic citation validation and confidence scoring.

---

## Prompt Iteration History (r0 → r1 → r2 → r3)

Archived prompt revisions and logged traces remain preserved in [`prompts/archive/`](prompts/archive/) and [`data/prompt_iterations.json`](data/prompt_iterations.json):

- **`r0 → r1` (`iter-r0-to-r1`):**
  - *Observed Failure:* `dev-06` (`"did narendar modi die"` vs. `"our pm is not dead"`) was classified as `Contradicted` across all `r0` versions with `High` confidence on `V3 r0`.
  - *Change & Result:* Added entity/date/scope rules and capped `Insufficient Evidence` confidence; `V2 r1` passed `dev-06` (`7/7` held-out), while `V3 r1` still failed `dev-06` and `V2 r1` failed `e2e-02`.
- **`r1 → r2` (`iter-r1-to-r2`, Frozen Baseline):**
  - *Observed Failures:* Stage 2 in `V3 r1 dev-06` equated `"our pm"` with Modi; `V2 r1 e2e-02 C2` collapsed conflicting safety sources to `Contradicted`.
  - *Change & Result:* Added cross-stage `unresolvedClaimEntities` → `identityResolution` handoff, V2 conflict examples, and Stage 4 critical perspective. `V3 r2` reached `100.0%` (`6/6` dev, Stage 4 `temp = 0.0` frozen); `V2 r2` reached `100.0%` (`7/7` held-out).
- **`r2 → r3` (`prompts/v3_r3/`, Experimental Long-Context & Schema Iteration):**
  - *Observed Failures:* On 10,038-word `lc-07`, `V3 (r2)` misclassified `C3` (`Zurich office lease`) as `Contradicted` with `High` confidence by citing a Geneva lease renewal; Stage 4 also emitted bare arrays `[...]` causing `2` spurious Stage 4b triggers on `lc-03`/`lc-06`. During `r3` iteration, early drafts regressed on `dev-06` (unnamed source role `"our pm"`), hit a 203k-char token repetition loop in Stage 4, and paired `evidenceMatchesClaimScope: false` with `Contradicted` on `unseen-01`.
  - *Changes:* Added Gemini `responseSchema`, `maxOutputTokens: 4096`, `evidenceMatchesClaimScope` confidence capping, source-side unnamed-title non-linking rules, and the strict logical invariant (`evidenceMatchesClaimScope: false => verdict MUST be Insufficient Evidence`).
  - *Retest Outcome:* `V3_r3` passed `3/3` targeted long-context (`lc-03`, `lc-06`, `lc-07` fixed `1/2 → 2/2`), `4/4` unseen generalisation (`1,417w`–`2,600w`), and `6/6` frozen dev regression (`held_out` split not re-run on `V3_r3`).

---

## Technology Stack

- **Framework & UI:** Next.js 15 (`App Router`), React 19, TypeScript 5.8, Tailwind CSS v4
- **LLM SDK:** `@google/genai` (`^1.0.0`, tested with `gemini-3.5-flash-lite`)
- **Document Parsing:** `pdf-parse` (`^1.1.1`) for PDF text extraction + UTF-8 `.txt` ingestion
- **Testing:** Node.js built-in test runner (`node --experimental-strip-types --test`)
- **Stateless Hosting:** Read-only JSON academic records ([`data/public_academic_records.json`](data/public_academic_records.json)) + React/browser `sessionStorage` on Vercel (zero external database)

---

## Repository Structure & Academic Evidence

```text
├── prompts/
│   ├── v1/verify.json                     # Frozen V1 baseline (r0)
│   ├── v2/verify.json                     # Frozen V2 refined prompt (r2)
│   ├── v3/                                # Frozen V3 stages 1–5 + 4b (r2)
│   ├── v3_r3/                             # Experimental r3 long-context & schema-hardened prompts
│   └── archive/
│       ├── r0/                            # Preserved r0 originals (V1, V2, V3)
│       └── r1/                            # Preserved r1 prompts (V2, V3)
├── data/
│   ├── eval_benchmark.json                # 13-case frozen benchmark (6 dev / 7 held-out)
│   ├── long_context_benchmark.json        # 7 synthetic long-document cases (467w–10,038w)
│   ├── long_context_lc07_revision_archive.json # Preserved original & revised lc-07 wording + V1 baseline
│   ├── long_context_unseen_cases.json     # 4 unseen long-context generalisation cases (1,417w–2,600w)
│   ├── app_validation_tests.json          # 4 deterministic input/file validation cases
│   ├── prompt_iterations.json             # Structured r0 -> r1 -> r2 iteration log
│   ├── public_academic_records.json       # Privacy-reviewed read-only production archive
│   └── runs.json                          # Local development persistence store
├── exports/                               # Exported evaluation & long-context artifacts
│   ├── dev_r3_regression.json             # V3_r3 on 6 frozen development cases
│   ├── long_context_results.{csv,json}    # Unmodified V1 / V2 / V3 r2 baseline across 7 LC cases
│   ├── long_context_r3_comparison.json    # Side-by-side r2 vs r3 targeted regression results
│   ├── long_context_r3_unseen.json        # V3_r3 on 4 unseen generalisation cases
│   ├── long_context_r3_traces.json        # Full V3_r3 stage traces across all 13 r3 test runs
│   └── temperature_experiment.{csv,json}  # Controlled Stage 4 temp 0.0 vs 0.3 comparison
└── src/
    ├── app/api/                           # verify, verify/v3-step, evaluate, prompts, runs, parse-source, app-validation, health
    ├── components/                        # OverviewSection, VerifyClaimsSection, PromptWorkflowSection, EvaluationSection
    └── lib/                               # pipeline, v3-schemas, input-validation, evaluator, confidence, citation-validator, injection-guard, llm, storage
```

---

## How to Start & Test the Project

### Option A: Use the Live Deployed Application (No Local Setup Needed)
Open [`https://truthlens-mauve-seven.vercel.app/`](https://truthlens-mauve-seven.vercel.app/) and walk through:
1. **Overview** — Project architecture, prompt engineering summary, verification statistics, and Responsible AI disclosures.
2. **Verify Claims** — Click any of the **8 Demonstration Presets** (Basic Factual, Compound Claim, Conflicting Sources, Ambiguous Identity, Insufficient Evidence, Numerical Discrepancy, Prompt Injection, Long Document) or upload a `.pdf`/`.txt` file, select `V1`, `V2`, `V3`, `V3 r3 (Exp.)`, or `Compare V1–V3`, and inspect verdicts, citations, comparison tables, and JSON/MD exports.
3. **Prompt Workflow** — Click through the interactive 6-stage architecture diagram, switch to **Execution Traces** to inspect exact prompts and raw outputs, or open **Prompt Evolution (`r0 → r3`)**.
4. **Evaluation** — Inspect V1–V3 benchmark tables, temperature study, long-document & `V3_r3` results, and run the **Application & Website Input Validation Tests** (`4/4` checks, zero LLM calls).

---

### Option B: Run Locally

#### Prerequisites
- **Node.js 22+** (tested on Node `v24.17.0`; required for `node --experimental-strip-types --test`)
- **npm**
- A Google Gemini API key (only required for live LLM calls; offline unit tests and stored academic records run without an API key)

#### 1. Install & Configure Environment
```bash
# Install dependencies
npm install

# Configure environment variables (Linux/macOS)
cp .env.example .env.local

# Windows PowerShell equivalent:
# Copy-Item .env.example .env.local
```
Edit `.env.local` and set:
```env
GEMINI_API_KEY=<your-google-gemini-api-key>
GEMINI_MODEL=gemini-3.5-flash-lite
```

#### 2. Run Type Checks, Automated Unit Tests & Production Build
```bash
# TypeScript static type check
npx tsc --noEmit

# Run all 18 deterministic unit & simulated fixture tests (zero Gemini API calls)
npm test

# Build production Next.js bundle (also validates route types & static pages)
npm run build
```

#### 3. Start the Application
```bash
# Start production server (recommended for clean demos & HTTP testing)
npm run start -- -p 3000

# Or start local development server with hot reload
npm run dev
```
Open [`http://localhost:3000`](http://localhost:3000) in your browser.

#### 4. Smoke-Test HTTP Endpoints & Document Uploads
Once the server is running on port `3000`, verify core endpoints cleanly (these read-only & deterministic checks use zero Gemini quota):

```bash
# 1. Health & configuration check
curl http://127.0.0.1:3000/api/health

# 2. Check loaded prompt templates (14 templates across V1, V2, V3 r2, V3_r3)
curl http://127.0.0.1:3000/api/prompts

# 3. Deterministic app-validation suite (4/4 input & corrupt PDF/TXT guard checks)
curl -X POST http://127.0.0.1:3000/api/app-validation

# 4. File ingestion check (.txt or .pdf -> extracted text + charCount)
curl -X POST http://127.0.0.1:3000/api/parse-source -F "file=@README.md"
```

---

### Vercel Deployment (Database-Free)

TruthLens deploys directly to Vercel from GitHub without any database:

1. Import `Manan-sharma99/truthlens` in Vercel (Next.js preset, root directory `.`).
2. Add Environment Variables in Vercel Project Settings:
   - `GEMINI_API_KEY`: Your Google Gemini API key (kept strictly server-side).
   - `GEMINI_MODEL`: Target Gemini model ID (set to `gemini-3.5-flash-lite` in production).
3. Push to `main`. In production (`VERCEL=1` / `NODE_ENV=production`), TruthLens runs in **read-only historical + live session mode**:
   - Historical benchmark records and archives load read-only from [`data/public_academic_records.json`](data/public_academic_records.json) and `exports/` via `outputFileTracingIncludes` in [`next.config.ts`](next.config.ts).
   - Live verifications (`V1`, `V2`, `V3`, `V3_r3`, and `Compare V1–V3`) return complete execution traces (`systemPrompt`, rendered prompts, raw outputs, citations, confidence, latency, tokens) and persist in shared React state + browser `sessionStorage` across tab switches.
   - `POST /api/evaluate` and `DELETE /api/runs` return `HTTP 403` in production to protect shared quota and academic archives, while `POST /api/verify` and `POST /api/verify/v3-step` enforce per-IP rate limiting (`30 req / 60s`), `100,000`-char source limits, and `60s` per-stage duration budgets.

---

## API Configuration

Environment variables are configured in `.env.local` (excluded from Git via [`.gitignore`](.gitignore)). Do **not** commit `.env.local` or real keys; use [`.env.example`](.env.example) as a template:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for live calls) | `""` | Google Gemini API key read server-side in [`src/lib/llm.ts`](src/lib/llm.ts). |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Target Gemini model ID (`gemini-3.5-flash-lite` used across repository experiments & deployment). |

---

## Actual Experimental Results

All factual benchmark labels in [`data/eval_benchmark.json`](data/eval_benchmark.json) are marked **`provisional`** pending manual academic review. Revisions are never combined silently, and incomplete evaluations are explicitly labeled. Model used for live runs: `gemini-3.5-flash-lite`.

| Eval ID | Suite / Split | Prompt Revision | Status (Cases) | Overall Acc. (Expected) | Atomic Acc. | End-to-End Acc. | Citation Validity | Overconfidence | Failures |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `a797af15` | Development | **V1 (`r0` baseline)** | Complete (`6/6`) | 87.5% | 75.0% (`4` cases) | 100.0% (`2` cases) | 100.0% | 0.0% | `1` (`dev-06` Verdict Mismatch) |
| `898f7296` | Development | **V2 (`r1`)** | Complete (`6/6`) | 87.5% | 100.0% (`4` cases) | 75.0% (`2` cases) | 100.0% | 0.0% | `1` (`e2e-02` Verdict Mismatch) |
| `c707e9ed` | Dev Retest | **V2 (`r2`)** | Targeted (`2/2`: `dev-06`, `e2e-02`) | 100.0% | 100.0% (`1` case) | 100.0% (`1` case) | 100.0% | 0.0% | `0` *(full `6/6` V2 `r2` dev run blocked by 429 quota)* |
| `f3838987` | Development | **V3 (`r2`, Stage 4 `temp=0.0`)** | Complete (`6/6`) | **100.0%** | **100.0%** (`4` cases) | **100.0%** (`2` cases) | **100.0%** | **0.0%** | `0` (`2/6` Stage 4b rescues) |
| `68bbc323` | Held-Out | **V1 (`r0` baseline)** | Complete (`7/7`) | 87.5% | 80.0% (`5` cases) | 100.0% (`2` cases) | 100.0% | 0.0% | `1` (`held-06` causal Verdict Mismatch) |
| `f7d19380` | Held-Out | **V2 (`r2`)** | Complete (`7/7`) | **100.0%** | **100.0%** (`5` cases) | **100.0%** (`2` cases) | **100.0%** | **0.0%** | `0` |
| `3a5d9881` | Held-Out | **V3 (`r2`, Stage 4 `temp=0.0`)** | **INCOMPLETE (`2/7`)** | 100.0% *(partial)* | 100.0% (`1` case) | 100.0% (`1` case) | 100.0% | 0.0% | `0` on `held-01`, `held-02`; `held-03`..`07` blocked by `429 RESOURCE_EXHAUSTED` |

### Application Validation Suite (`POST /api/app-validation`)
All **`4/4`** deterministic website/input validation checks pass:
- `app-01`: Empty claim rejection (`HTTP 400`)
- `app-02`: Empty reference source rejection (`HTTP 400`)
- `app-03a`: Corrupt PDF rejection (`HTTP 400`)
- `app-03b`: Empty `.txt` upload rejection (`HTTP 400`)

---

## Controlled Temperature Experiment (Stage 4)

A controlled comparison of Stage 4 (`v3-stage-4-r2`) temperature `0.0` vs. `0.3` was executed on the identical `6`-case `development` split using `V3 r2` and `gemini-3.5-flash-lite`:

| Metric | Stage 4 `temp = 0.0` (`f3838987`) | Stage 4 `temp = 0.3` (`af3a0b45`) |
| :--- | :--- | :--- |
| **Verdict Accuracy (Expected Claims)** | 100.0% (`8/8`) | 100.0% (`8/8`) |
| **Citation Validity** | 100.0% (`8/8`) | 100.0% (`8/8`) |
| **Extracted Claims Denominator** | `8` claims (`5/8` agreed, `3/8` disagreed) | `9` claims (`6/9` agreed, `3/9` disagreed) |
| **Stage 4b Activations & Effectiveness** | `2/6` cases (`atomic-01`, `e2e-02`); `3/3` claims rescued | `2/6` cases (`atomic-01`, `e2e-02`); `3/3` claims rescued |
| **Duplicate / Extra Claim Failures** | **0** | **1** (`atomic-02` split into `C1` + redundant `C2`) |
| **Average Latency / Case** | 9,222 ms | 19,332 ms |
| **Total Tokens** | 30,632 | 31,767 |

**Decision:** Stage 4 temperature **`0.0`** was selected and frozen because `0.3` added latency, token overhead, and claim-splitting redundancy without improving accuracy.

---

## Long-Document & V3_r3 Generalisation Experiments

To evaluate document lengths beyond short passages, a synthetic `7`-case benchmark (`467w`–`10,038w`, `10` expected claims) was created in [`data/long_context_benchmark.json`](data/long_context_benchmark.json) (kept strictly separate from frozen `eval_benchmark.json`).

### Baseline (`V1`, `V2`, `V3 r2` Unmodified — `gemini-3.5-flash-lite`)
- **`V1`:** `7/7` PASS (`10/10` verdicts, `9/9` citations verified, `36,701` total tokens, avg `5,925 ms`).
- **`V2`:** `7/7` PASS (`10/10` verdicts, `10/10` citations verified, `46,242` total tokens, avg `5,540 ms`).
- **`V3 (r2)`:** `6/7` PASS (`9/10` verdicts, `13/13` citations, `110,198` total tokens, avg `19,611 ms`). Failed `lc-07` (`10,038w`) `C3` (`Zurich office lease`) by citing Geneva lease renewal as `Contradicted` with `High` confidence, and triggered `2` spurious Stage 4b calls (`lc-03`, `lc-06`) when Stage 4 returned bare JSON arrays `[...]`.

### Experimental `V3_r3` Evaluations (`prompts/v3_r3/`)
- **Targeted Regression (`lc-03`, `lc-06`, `lc-07`):** **`3/3` PASS** (`5/5` verdicts, `5/5` citations verified, `82,912` total tokens; `lc-07` `C3` fixed to `Insufficient Evidence`; spurious Stage 4b calls on `lc-03`/`lc-06` eliminated; `lc-07` `C2` valve-fatigue decomposition preserved cleanly).
- **Unseen Generalisation Suite ([`data/long_context_unseen_cases.json`](data/long_context_unseen_cases.json), `4` cases `1,417w`–`2,600w`):** **`4/4` PASS** (`8/8` verdicts, `10/10` citations verified after final invariant update; tests disjoint Compound/Lab conflation, Q4-vs-Q1 timeframe mismatch, maritime causal mismatch, and dual-source conflict + absent site).
- **Frozen Development Regression ([`exports/dev_r3_regression.json`](exports/dev_r3_regression.json)):** **`6/6` PASS** (`8/8` verdicts, `9/9` citations verified; `dev-06` retested cleanly after source-side title & `maxOutputTokens: 4096` fix). *Caveat: `V3_r3` has not been evaluated on the 7 historical `held_out` cases.*
- **HTTP Endpoint Long-Doc E2E Check:** Locally tested `83,533`-char `.txt` (`10,038w`) & `51,807`-byte `.pdf` (`5,108w`) via `/api/parse-source`, `100,005`-char rejection (`400 PAYLOAD_TOO_LARGE`), `V2` PDF verification (`200`), and staged `V3_r3` `/api/verify/v3-step` Stages `1–3` (`200`) before hitting daily Free-Tier `429 GEMINI_RATE_LIMIT` at Stage 4 (returned cleanly as structured JSON).

---

## Testing Methodology

- **Split & Mode Separation:** [`data/eval_benchmark.json`](data/eval_benchmark.json) separates `development` (`6` cases) and `held_out` (`7` cases), plus `atomic` vs. `end_to_end` metrics. Ground-truth fields (`expectedClaims`, `notes`, `labelStatus`, `split`) are never sent to the LLM.
- **Pipeline vs. Website Checks:** Prompt accuracy experiments run against internal library functions (`pipeline.ts` / `evaluator.ts`) are reported separately from HTTP/UI checks (`/api/app-validation`, `/api/parse-source`, `/api/verify`, `/api/verify/v3-step`).
- **Automated Unit Tests (`npm test`):** **`18/18` passing unit tests** in [`src/lib/__tests__/core.test.ts`](src/lib/__tests__/core.test.ts) covering citation validation, confidence & `evidenceMatchesClaimScope` rules, injection delimiter isolation, V1–V3/V3_r3 template loading, conditional Stage 4b execution (`[SIMULATED FIXTURE]`), benchmark label isolation, 1-to-1 claim matching & accumulator recomputation, Stage 4 bare-array normalization, strict `SchemaValidationError` non-coercion, `100,000`-char input bounds, read-only production mode, and non-JSON timeout error handling.

---

## Responsible AI & Current Limitations

1. **Dependence on User-Supplied Sources (No Web Search):** TruthLens verifies claims strictly against uploaded/pasted reference text without internet retrieval or RAG; real-world facts absent from supplied text return `Insufficient Evidence`.
2. **Unverified Source Credibility:** Uploaded documents are labeled `Unverified User-Supplied Source`. TruthLens verifies internal textual consistency, not external source authority.
3. **Citation Validity ≠ Factual Truth:** `100%` verbatim citation validity confirms the quote exists in the source text—not that the source text or claim is objectively true. `Factual Truth Confidence` is computed separately.
4. **Residual Hallucination & Output Loops:** Smaller models (`gemini-3.5-flash-lite`) can still conflate entities or enter token repetition loops under strict schemas; human review of cited quotes remains essential.
5. **Gemini API Quotas & Vercel Serverless Bounds:** Subject to Gemini Free-Tier rate/daily limits (`5 RPM` / `500 RPD`) and Vercel `4.5 MB` upload / `60s` per-stage execution caps.
6. **Stateless Session Storage & Provider Privacy:** Production stores live session runs only in browser `sessionStorage` (no database), while submitted claims and reference documents are transmitted to Google's Gemini API for inference—users should avoid uploading private PII or confidential secrets.

---

## Future Scope

- Complete the resumed `V3 r2` and `V3_r3` runs across all `7` `held_out` cases under higher-quota API keys.
- Conduct independent human review to promote benchmark ground-truth labels from `provisional` to `reviewed`.
- Benchmark higher-capacity reasoning models under identical frozen prompts and `temp = 0.0` settings.

---

## Team Contributions

*Project team member names and individual task allocations are left blank for accurate completion by the authors prior to submission.*

| Team Member | Role | Assigned Contributions |
| :--- | :--- | :--- |
| `[Member 1 — Name / ID]` | `[Role]` | `[Verified contributions]` |
| `[Member 2 — Name / ID]` | `[Role]` | `[Verified contributions]` |
| `[Member 3 — Name / ID]` | `[Role]` | `[Verified contributions]` |
