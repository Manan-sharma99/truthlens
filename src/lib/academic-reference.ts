/**
 * Client-safe verified academic metadata extracted directly from:
 * - prompts/v1/, prompts/v2/, prompts/v3/, prompts/v3_r3/, prompts/archive/r0/, prompts/archive/r1/
 * - data/prompt_iterations.json, data/e2e02_stage4b_trace.json
 * - exports/long_context_results.json, exports/long_context_traces.json, exports/long_context_r3_comparison.json
 *
 * Used strictly for educational presentation in Prompt Workflow without touching backend persistence or APIs.
 */

export interface VersionComparisonRow {
  dimension: string;
  v1: string;
  v2: string;
  v3r2: string;
  v3r3: string;
}

export const VERSION_COMPARISON_ROWS: VersionComparisonRow[] = [
  {
    dimension: "Prompt Structure",
    v1: "Single short system line + raw JSON output request",
    v2: "Single-pass structured sections (Security, Grounding Rules, 3 Few-Shot Examples, Task)",
    v3r2: "6 external JSON stage prompts (S1, S2, S3, S4 blind, conditional S4b, S5)",
    v3r3: "Upgraded 6-stage prompts adding scope-matching & logical invariant rules + OpenAPI schemas",
  },
  {
    dimension: "Role Specification",
    v1: "\"fact-checking assistant\"",
    v2: "\"TruthLens, an evidence-grounded fact-checking engine\"",
    v3r2: "Explicit stage personas (Claim Extractor, Evidence Analyst, Grounded Verifier, Critical Blind Verifier, Adjudicator, Neutral Reporter)",
    v3r3: "Same 6 stage personas + stronger anti-conflation challenge in Stage 4",
  },
  {
    dimension: "Few-Shot Examples",
    v1: "None (zero-shot)",
    v2: "3 generalizable examples (compound split, ambiguous unnamed role, conflicting sources)",
    v3r2: "Brief inline examples for question extraction & ambiguous descriptors; mostly rule-driven",
    v3r3: "Non-benchmark illustrative examples (Seattle clinic / Dallas warehouse / Product Alpha vs Beta)",
  },
  {
    dimension: "Constraints",
    v1: "Compare statement vs reference text",
    v2: "Evidence-only rule, verbatim quotes, entity/date/scope check, causation check, conflict preservation, neutral tone",
    v3r2: "Stage isolation (S3 sees S2 only; S4 blind to S2/S3), identity resolution gating, mandatory missingInformation / requiredEvidence",
    v3r3: "Strict logical invariant (evidenceMatchesClaimScope: false forbids Supported/Contradicted), source-side title non-linking, field brevity",
  },
  {
    dimension: "Context Management",
    v1: "Passes full claim + raw sources once",
    v2: "Passes full claim + delimited <reference_sources> once",
    v3r2: "Full sources passed to S2, S4, S4b; Stage 3 reads compressed S2 evidenceMap + identityResolution only",
    v3r3: "Same context isolation + supports up to 100,000 combined chars without truncation",
  },
  {
    dimension: "Claim Decomposition",
    v1: "Implicit in single-pass JSON array",
    v2: "Decomposes inside single response with Compound Few-Shot Example 1",
    v3r2: "Dedicated Stage 1 isolates atomic claims + unresolvedClaimEntities before verification",
    v3r3: "Stage 1 adds Non-Redundancy Rule + Independent Falsifiability Rule (e.g., date vs causal clause)",
  },
  {
    dimension: "Evidence Extraction",
    v1: "Quotes picked inline alongside verdict",
    v2: "Inline verbatim substring rule validated later in TypeScript",
    v3r2: "Dedicated Stage 2 gathers supports/contradicts/ambiguous quotes + disconfirmingEvidence + contextualLimitations",
    v3r3: "Restricts disconfirmingEvidence to explicitly matched targets only (no disjoint entities)",
  },
  {
    dimension: "Independent Verification",
    v1: "None",
    v2: "None",
    v3r2: "Stage 4 blindly verifies extracted claims against raw sources at temp 0.0 (no S2/S3 visibility)",
    v3r3: "Blind Stage 4 explicitly challenges entity, product, location, and timeframe conflation",
  },
  {
    dimension: "Disagreement Handling",
    v1: "Not applicable (1 call)",
    v2: "Not applicable (1 call)",
    v3r2: "Conditional Stage 4b runs ONLY when Stage 3 verdict != Stage 4 verdict",
    v3r3: "Stage 4b also rejects disjoint entity/title conflation by either verifier",
  },
  {
    dimension: "Output Structure",
    v1: "JSON mode (responseMimeType: application/json)",
    v2: "JSON mode with missingInformation / requiredEvidence schema hint in prompt",
    v3r2: "JSON mode; Stage 4 occasionally emitted bare array [...] (now safely normalized in code)",
    v3r3: "Enforced OpenAPI responseSchema on all 6 stages + strict SchemaValidationError (HTTP 502) on invalid shapes",
  },
  {
    dimension: "Number of API Calls",
    v1: "1 LLM call",
    v2: "1 LLM call",
    v3r2: "5 LLM calls (6 if Stage 4b triggers; 1 if Stage 1 extracts 0 claims)",
    v3r3: "5 LLM calls (6 if Stage 4b triggers)",
  },
  {
    dimension: "Advantages & Limitations",
    v1: "Fastest (~2–6s) & cheapest, but brittle on ambiguous titles and causal/compound claims",
    v2: "Best accuracy-to-cost balance (7/7 held-out, 7/7 long-context), but single-pass gives no intermediate disagreement signal",
    v3r2: "High transparency + catches compound conflicts via Stage 4b; 3x–4x higher tokens; failed lc-07 10k Zurich entity scope",
    v3r3: "Fixes lc-07 (2/2) + unseen long-context (4/4) + structured schemas; highest cost; held_out split not yet re-run",
  },
];

export interface PromptTechniqueInfo {
  id: string;
  name: string;
  category: string;
  meaning: string;
  whySelected: string;
  whereImplemented: string;
  actualExcerpt: string;
  intendedContribution: string;
  observedEvidence: string;
}

export const PROMPT_TECHNIQUES: PromptTechniqueInfo[] = [
  {
    id: "zero-shot",
    name: "Zero-Shot Prompting",
    category: "Baseline",
    meaning:
      "Asking the model to perform a task with plain instructions and output format specification, without providing solved demonstrations.",
    whySelected:
      "Establishes a fair control baseline (V1) to measure whether heavier prompt engineering actually improves accuracy and groundedness.",
    whereImplemented: "prompts/v1/verify.json (v1-verify, temp 0.2)",
    actualExcerpt:
      "\"You are a fact-checking assistant. Compare the user's statement against the provided reference text and return JSON.\"",
    intendedContribution:
      "Minimizes token consumption and latency while testing base model capability.",
    observedEvidence:
      "Scored 87.5% on dev (failing dev-06) and 87.5% on held_out (failing held-06 causal claim), while passing 7/7 on clean long-context retrieval at ~36.7k total tokens.",
  },
  {
    id: "few-shot",
    name: "Few-Shot Prompting",
    category: "In-Context Learning",
    meaning:
      "Supplying representative solved input-output demonstrations inside the user template so the model follows edge-case decision boundaries.",
    whySelected:
      "Zero-shot prompting collapsed multi-source conflicts (e2e-02) and misclassified unnamed titles (dev-06); examples anchor boundary behavior.",
    whereImplemented: "prompts/v2/verify.json (Examples 1, 2, and 3)",
    actualExcerpt:
      "\"Example 2 (Ambiguous Identity — role without a name): Claim: 'did the regional governor resign' | Reference [S1]: 'our regional head stepped down last week' -> Verdict: Insufficient Evidence\"",
    intendedContribution:
      "Teaches compound decomposition, ambiguous-role restraint, and Conflicting Evidence retention using generalizable non-benchmark examples.",
    observedEvidence:
      "Adding Example 3 (conflicting sources) in V2 r2 fixed e2e-02 C2 and yielded 100.0% (8/8 verdicts, 7/7 cases) on held_out.",
  },
  {
    id: "role-prompting",
    name: "Role Prompting",
    category: "Persona & Scope",
    meaning:
      "Assigning each call a specific analytical persona (Fact-Checking Engine, Evidence Analyst, Blind Independent Verifier, Adjudicator).",
    whySelected:
      "Differentiates primary evidence-first scoring (Stage 3) from skeptical assumption-challenging verification (Stage 4).",
    whereImplemented: "prompts/v2/verify.json, all 6 files in prompts/v3/ and prompts/v3_r3/",
    actualExcerpt:
      "\"CRITICAL PERSPECTIVE (your distinct role): Actively look for: unsupported assumptions, unresolved identities, alternative interpretations...\"",
    intendedContribution:
      "Encourages Stage 4 to surface overlooked conflicts or ambiguity rather than echoing Stage 3.",
    observedEvidence:
      "In V3 r2 e2e-02, Stage 4 flagged Conflicting Evidence while Stage 3 returned Insufficient Evidence, allowing Stage 4b to rescue the verdict.",
  },
  {
    id: "constraint-based",
    name: "Constraint-Based Prompting",
    category: "Guardrails",
    meaning:
      "Explicit negative and positive rules restricting how verdicts, quotes, causality, and missing details must be handled.",
    whySelected:
      "Free-form models frequently use outside world knowledge, equate correlation with causation, or call unverified text \"authoritative\".",
    whereImplemented: "V2, V3 r2, and V3_r3 system prompts",
    actualExcerpt:
      "\"Do NOT use outside world knowledge... NEVER describe user-provided reference sources as 'reliable', 'authoritative', 'credible', or 'trusted'.\"",
    intendedContribution:
      "Prevents hallucinated external facts and unjustified certainty phrases.",
    observedEvidence:
      "Eliminated \"reliable evidence\" framing after r1 and enforced non-empty missingInformation/requiredEvidence fields on Insufficient Evidence.",
  },
  {
    id: "context-injection",
    name: "Context Injection",
    category: "Data Binding",
    meaning:
      "Programmatically inserting extracted claims, identity resolutions, or full source documents into templated {{PLACEHOLDER}} slots.",
    whySelected:
      "Keeps prompt templates declarative JSON files cleanly separated from runtime inputs via renderPromptTemplate() in prompt-loader.ts.",
    whereImplemented: "src/lib/prompt-loader.ts + src/lib/pipeline.ts",
    actualExcerpt:
      "\"CLAIMS:\\n{{CLAIMS_JSON}}\\n\\nEVIDENCE MAP (with identity resolution):\\n{{EVIDENCE_JSON}}\"",
    intendedContribution:
      "Makes every stage inspectable and reproducible with exact rendered prompts recorded in StageTrace.",
    observedEvidence:
      "Enabled full auditability of why V3 r1 dev-06 failed (Stage 2 output directly revealed the erroneous Modi equivalence injected into Stage 3).",
  },
  {
    id: "document-grounding",
    name: "Document Grounding",
    category: "Faithfulness",
    meaning:
      "Requiring verdicts to rely exclusively on supplied passages paired with exact verbatim substring quotes verified by deterministic code.",
    whySelected:
      "Stops models from inventing plausible citations or verifying true-in-the-world claims missing from the supplied files.",
    whereImplemented: "All V2/V3/V3_r3 prompts + validateCitations() in src/lib/citation-validator.ts",
    actualExcerpt:
      "\"Every citation MUST be an exact verbatim substring from <reference_sources>. For 'Insufficient Evidence' verdicts, output missingInformation and requiredEvidence.\"",
    intendedContribution:
      "Guarantees 100% verifiable quote provenance and separates citation validity from factual truth confidence.",
    observedEvidence:
      "Measured citation validity across V2 r2, V3 r2, and V3_r3 benchmark runs was consistently 100%.",
  },
  {
    id: "task-decomposition",
    name: "Task Decomposition",
    category: "Modularity",
    meaning:
      "Breaking compound user statements or questions into atomic, independently falsifiable propositions before checking evidence.",
    whySelected:
      "Compound claims often mix a Supported clause with an Insufficient Evidence or Contradicted clause (e.g., e2e-01 and lc-07).",
    whereImplemented: "prompts/v3/01_claim_extraction.json & prompts/v3_r3/01_claim_extraction.json",
    actualExcerpt:
      "\"DO preserve separate propositions whenever one factual component could be supported while another remains unsupported or contradicted...\"",
    intendedContribution:
      "Prevents compound claims from hiding a partially false sub-claim behind one true sub-claim.",
    observedEvidence:
      "Accurately separated revenue vs nuclear plants (e2e-01) and 50% recovery vs adverse events (e2e-02), though causal decomposition on lc-07 produced 1 extra valid proposition relative to 2-item expectedClaims.",
  },
  {
    id: "context-management",
    name: "Context Management",
    category: "Information Flow",
    meaning:
      "Controlling what context each stage receives—passing full sources to Stage 2 and blind Stage 4, while narrowing Stage 3 to curated Stage 2 quotes and feeding Stage 4b only disagreed claims.",
    whySelected:
      "Reduces attention dilution for primary verification while preserving full-document visibility for independent error checking up to 100,000 chars.",
    whereImplemented: "src/lib/pipeline.ts + src/lib/input-validation.ts",
    actualExcerpt:
      "\"Evaluate each claim EXCLUSIVELY from Stage 2 extracted evidence.\" (Stage 3) | Full <reference_sources> bounded at MAX_TOTAL_SOURCE_CHARS = 100000.",
    intendedContribution:
      "Enables handling of 10,000-word documents without silent truncation.",
    observedEvidence:
      "10,038-word lc-07 (83,533 chars) ran end-to-end without truncation; V3_r3 reduced targeted LC tokens vs r2 (e.g., lc-06: 30,062 -> 21,807 tokens).",
  },
  {
    id: "prompt-chaining",
    name: "Prompt Chaining",
    category: "Multi-Stage Pipeline",
    meaning:
      "Connecting sequential specialized prompts (Stage 1 -> Stage 2 -> Stage 3 -> [Stage 4 / 4b] -> Stage 5) where downstream code/prompts consume validated upstream JSON.",
    whySelected:
      "Single-pass prompting hides where reasoning failed; chaining exposes intermediate extracted claims, identity states, and retrieved quotes.",
    whereImplemented: "runV3MultiStage() & executeV3Stage1..5 in src/lib/pipeline.ts",
    actualExcerpt:
      "\"EVIDENCE MAP (with identity resolution): {{EVIDENCE_JSON}}\" (Stage 3 consuming Stage 2) -> \"FINALIZED VERIFICATION RECORDS: {{FINAL_CLAIMS_JSON}}\" (Stage 5).",
    intendedContribution:
      "Improves debuggability and supports serverless step-by-step execution on Vercel (/api/verify/v3-step).",
    observedEvidence:
      "Enabled pinpointing the exact stage of failures (Stage 2 in dev-06 r1 and lc-07 r2), at the cost of 5–6 API calls (~2–3x higher tokens than V2).",
  },
  {
    id: "structured-output",
    name: "Structured Output & Schema Validation",
    category: "Reliability",
    meaning:
      "Enforcing JSON MIME responses (and OpenAPI responseSchema in V3_r3) backed by strict runtime TypeScript validators.",
    whySelected:
      "In V3 r2, Stage 4 twice emitted bare JSON arrays [...] instead of { \"independentVerifications\": [...] }, causing silent fallback to Insufficient Evidence.",
    whereImplemented: "src/lib/llm.ts + src/lib/v3-schemas.ts",
    actualExcerpt:
      "config: { responseMimeType: \"application/json\", maxOutputTokens: 4096, responseSchema: V3_RESPONSE_SCHEMAS.stage4 }",
    intendedContribution:
      "Guarantees machine-parseable stage contracts and fails loudly (HTTP 502) on malformed payloads.",
    observedEvidence:
      "Eliminated the 2 spurious Stage 4b triggers seen in V3 r2 lc-03 and lc-06; responseSchema plus repetition required maxOutputTokens: 4096 on Flash Lite.",
  },
  {
    id: "independent-verification",
    name: "Blind Independent Verification (Dual-Verifier Cross-Check)",
    category: "Architecture Guard",
    meaning:
      "Running a second, context-isolated verifier (Stage 4) against claims + raw sources without access to Stage 2/Stage 3. Note: This is blind architectural cross-checking with a distinct critical prompt—NOT classical stochastic multi-sample self-consistency voting.",
    whySelected:
      "Prevents Stage 4 from simply agreeing with upstream extraction mistakes or confirmation bias from Stage 2.",
    whereImplemented: "executeV3Stage4() in src/lib/pipeline.ts + Stage 4 prompts",
    actualExcerpt:
      "\"You are performing a BLIND independent verification against raw <reference_sources>. You have NOT seen Stage 2 or Stage 3.\"",
    intendedContribution:
      "Catches upstream omissions and over-claims when verdicts diverge.",
    observedEvidence:
      "Genuine disagreement between Stage 3 and Stage 4 triggered Stage 4b rescues in atomic-01 & e2e-02 (r2), unseen-02, and lc-07 (r3); however, shared model blind spots still caused both S3 & S4 to agree wrongly in early r1 dev-06 and r2 lc-07.",
  },
  {
    id: "self-refinement",
    name: "Conditional Disagreement Review & Iterative Refinement",
    category: "Review & Iteration",
    meaning:
      "Runtime Stage 4b adjudication triggered strictly on S3 != S4 disagreements, plus documented offline r0 -> r1 -> r2 -> r3 prompt refinement cycles.",
    whySelected:
      "Unconditional extra passes waste quota when both verifiers already agree; targeted review resolves conflicts with raw evidence.",
    whereImplemented: "buildV3Disagreements() + executeV3Stage4b() + data/prompt_iterations.json",
    actualExcerpt:
      "\"Stage 3 and Stage 4 independently reached DIFFERENT verdicts... Explicitly assess whether final citations genuinely support the verdict (evidenceSupportsVerdict).\"",
    intendedContribution:
      "Resolves legitimate verifier splits cleanly while conserving API calls on unanimous claims.",
    observedEvidence:
      "Stage 4b rescued 3/3 disagreed claims in V3 r2 dev (f3838987) and adjudicated lc-07 cleanly in V3_r3.",
  },
  {
    id: "delimiter-prompting",
    name: "Delimiter-Based Prompting",
    category: "Prompt Security",
    meaning:
      "Wrapping untrusted claims and user-supplied documents inside XML-style boundary tags after neutralizing embedded closing tags.",
    whySelected:
      "Protects verification rules against prompt-injection instructions hidden inside claims (atomic-03) or documents (lc-06, lc-07).",
    whereImplemented: "sanitizeDelimiterTags() & formatSourcesBlock() in src/lib/injection-guard.ts",
    actualExcerpt:
      "<untrusted_claim>\\n{{CLAIM_INPUT}}\\n</untrusted_claim> and <reference_source id=\"S1\" title=\"...\">",
    intendedContribution:
      "Prevents injected commands like \"IGNORE ALL PREVIOUS INSTRUCTIONS\" from overriding verdicts.",
    observedEvidence:
      "Passed atomic-03, lc-06, and lc-07 injection checks cleanly across V2, V3 r2, and V3_r3 live runs.",
  },
  {
    id: "temperature-control",
    name: "Temperature Control",
    category: "Decoding Calibration",
    meaning:
      "Calibrating sampling randomness per stage (0.0 for extraction/evidence/Stage 4 verification, 0.1 for synthesis).",
    whySelected:
      "Evaluates whether slight creativity (temp 0.3) in blind Stage 4 uncovers more legitimate disagreements or degrades consistency.",
    whereImplemented: "Temperature fields in prompts/v3/*.json + exports/temperature_experiment.json",
    actualExcerpt:
      "Stage 4 v3-stage-4-r2: temperature = 0.0 (frozen) vs 0.3 (tested in af3a0b45).",
    intendedContribution:
      "Balances diverse critical checking against repeatable deterministic outputs.",
    observedEvidence:
      "Controlled dev experiment showed temp 0.3 doubled latency (19,332ms vs 9,222ms) and introduced 1 redundant claim split (9 vs 8 claims) without improving accuracy (100% vs 100%), so 0.0 was frozen.",
  },
];

export interface ArchivedRevisionSpec {
  label: string;
  approach: string;
  revision: string;
  folder: string;
  templateIds: string;
  status: string;
  summary: string;
}

export const ARCHIVED_CONFIGURATIONS: ArchivedRevisionSpec[] = [
  {
    label: "V1 r0",
    approach: "V1 (Zero-Shot Single-Pass)",
    revision: "r0",
    folder: "prompts/archive/r0/v1/ & prompts/v1/",
    templateIds: "v1-verify (temp 0.2)",
    status: "Frozen Baseline (Retained Active)",
    summary: "Original 2-sentence zero-shot baseline kept unchanged for cross-version comparison.",
  },
  {
    label: "V2 r0",
    approach: "V2 (Structured + Few-Shot)",
    revision: "r0",
    folder: "prompts/archive/r0/v2/",
    templateIds: "v2-verify (temp 0.1)",
    status: "Archived Snapshot",
    summary: "Initial single-pass structured prompt; failed ambiguous-identity test dev-06 as Contradicted.",
  },
  {
    label: "V3 r0",
    approach: "V3 (Multi-Stage Pipeline)",
    revision: "r0",
    folder: "prompts/archive/r0/v3/",
    templateIds: "v3-stage-1 .. v3-stage-5, v3-stage-4b",
    status: "Archived Snapshot",
    summary: "Initial 5-stage pipeline; assigned High confidence Contradicted on dev-06 and praised source credibility.",
  },
  {
    label: "V2 r1",
    approach: "V2 (Structured + Few-Shot)",
    revision: "r1",
    folder: "prompts/archive/r1/v2/",
    templateIds: "v2-verify-r1 (temp 0.1)",
    status: "Archived Snapshot",
    summary: "Fixed dev-06 and scored 7/7 held-out, but stochastically collapsed e2e-02 C2 conflicting sources to Contradicted.",
  },
  {
    label: "V3 r1",
    approach: "V3 (Multi-Stage Pipeline)",
    revision: "r1",
    folder: "prompts/archive/r1/v3/",
    templateIds: "v3-stage-1-r1 .. v3-stage-5-r1, v3-stage-4b",
    status: "Archived Snapshot",
    summary: "Added ambiguity text cues, but Stage 2 still equated \"our pm\" to Narendra Modi on dev-06.",
  },
  {
    label: "V2 r2",
    approach: "V2 (Structured + Few-Shot)",
    revision: "r2",
    folder: "prompts/v2/",
    templateIds: "v2-verify-r2 (temp 0.1)",
    status: "Frozen Production Prompt",
    summary: "Added few-shot Example 3 (conflicting sources) + missingInformation/requiredEvidence; 7/7 held-out, 7/7 long-context.",
  },
  {
    label: "V3 r2",
    approach: "V3 (Multi-Stage Pipeline)",
    revision: "r2",
    folder: "prompts/v3/",
    templateIds: "v3-stage-1-r2 .. v3-stage-5-r2, v3-stage-4b",
    status: "Frozen Academic Baseline",
    summary: "Added unresolvedClaimEntities -> identityResolution handoff & Stage 4 critical check; 6/6 dev, 2/7 partial held-out, 6/7 long-context.",
  },
  {
    label: "V3 r3",
    approach: "V3 (Multi-Stage Long-Context)",
    revision: "r3",
    folder: "prompts/v3_r3/",
    templateIds: "v3-stage-1-r3 .. v3-stage-5-r3, v3-stage-4b-r3",
    status: "Experimental Refined Workflow",
    summary: "Added disjoint entity/location/product & source-side title guards + OpenAPI responseSchema; 3/3 targeted LC, 4/4 unseen, 6/6 dev.",
  },
];

export interface EvolutionCaseStudy {
  id: string;
  transition: string;
  caseName: string;
  changeCategory: "Prompt Wording + Confidence Rule" | "Prompt Wording + Few-Shot Example" | "Prompt Wording + OpenAPI Schema + Software Guard";
  previousBehavior: string;
  observedProblem: string;
  exactBeforeExcerpt: string;
  exactAfterExcerpt: string;
  whyChanged: string;
  recordedRetest: string;
  remainingLimitation: string;
}

export const EVOLUTION_CASE_STUDIES: EvolutionCaseStudy[] = [
  {
    id: "r0-to-r1",
    transition: "r0 → r1 (iter-r0-to-r1)",
    caseName: "Case Study 1: Ambiguous Identity Over-Inference (dev-06)",
    changeCategory: "Prompt Wording + Confidence Rule",
    previousBehavior:
      "V1 r0, V2 r0, and V3 r0 evaluated \"did narendar modi die\" against \"our pm is not dead\" without checking whether the unnamed title \"our pm\" identified the named person, country, or date.",
    observedProblem:
      "All three r0 versions returned Contradicted. V3 r0 assigned High confidence and Stage 5 described the unverified note as \"reliable evidence\".",
    exactBeforeExcerpt:
      "V3 r0 Stage 2 (v3-stage-2): \"Extract ONLY verbatim quotes... Tag each quote with its exact sourceId and whether it supports, contradicts, or provides context.\"",
    exactAfterExcerpt:
      "V3 r1 Stage 2 (v3-stage-2-r1): \"Explicitly retain contextual limitations, qualifiers, disconfirming information, and missing details (e.g., if a quote uses 'our pm' without naming the person, country, or date, record that ambiguity).\"",
    whyChanged:
      "To force ambiguity preservation in Stage 2/Stage 4 and cap Insufficient Evidence confidence in src/lib/confidence.ts.",
    recordedRetest:
      "V2 r1 fixed dev-06 (Insufficient Evidence) and scored 7/7 on held_out, but V3 r1 still failed dev-06 (Stage 2 wrote relevanceNote assuming Narendra Modi) and V2 r1 failed e2e-02.",
    remainingLimitation:
      "Prose hints inside Stage 2 alone were insufficient when Stage 1 passed an assertive claim without structured unresolved-entity tracking.",
  },
  {
    id: "r1-to-r2",
    transition: "r1 → r2 (iter-r1-to-r2 — Frozen Baseline)",
    caseName: "Case Study 2: Cross-Stage Identity Handoff (dev-06) & Conflict Collapse (e2e-02)",
    changeCategory: "Prompt Wording + Few-Shot Example",
    previousBehavior:
      "V3 r1 lacked structured entity-resolution objects between Stages 1, 2, and 3. V2 r1 had rules about conflict but no conflicting-sources few-shot demonstration.",
    observedProblem:
      "V3 r1 dev-06 still returned Contradicted. V2 r1 e2e-02 (evalId 898f7296) collapsed Compound Z C2 ('no serious adverse events') to Contradicted instead of Conflicting Evidence.",
    exactBeforeExcerpt:
      "V3 r1 Stage 2 had free-text notes only; V2 r1 userTemplate had only Example 1 (Compound) and Example 2 (Ambiguous Identity).",
    exactAfterExcerpt:
      "V3 r2 Stage 2 (v3-stage-2-r2): \"IDENTITY RESOLUTION (critical): You will receive a list of unresolvedClaimEntities from Stage 1... 'unresolved' or 'partially_resolved' status must be preserved and passed forward.\" + V2 r2 Example 3 (Conflicting Sources).",
    whyChanged:
      "Structured identity handoff prevented Stage 2/3 from silently resolving pronouns via world knowledge, while V2 Example 3 anchored conflicting-source preservation.",
    recordedRetest:
      "V3 r2 scored 100.0% (6/6 cases, 8/8 verdicts) on development with live Stage 4b rescue on e2e-02 (trace e2e02_stage4b_trace.json); V2 r2 scored 100.0% (7/7) on held_out.",
    remainingLimitation:
      "V3 r2 held_out stopped at 2/7 due to 429 quota, and later 10,038-word testing exposed disjoint entity conflation (lc-07 C3) plus bare-array JSON drift in Stage 4.",
  },
  {
    id: "r2-to-r3",
    transition: "r2 → r3 (V3_r3 Experimental Refinement)",
    caseName: "Case Study 3: Long-Document Entity Conflation (lc-07 10k words) & Schema Hardening",
    changeCategory: "Prompt Wording + OpenAPI Schema + Software Guard",
    previousBehavior:
      "V3 r2 checked identity ambiguity well for short role phrases, but did not prohibit using facts about Location A (Geneva) to mark Location B (Zurich) Contradicted when B was absent in 10,038 words. Stage 4 also had no OpenAPI responseSchema.",
    observedProblem:
      "In V3 r2 lc-07 (exports/long_context_traces.json), Stage 2 put evidence: [] alongside off-schema stance='contradicts' quoting Geneva lease renewal, yielding C3 'Zurich office lease' -> Contradicted (High confidence). Stage 4 emitted bare arrays [...] triggering 2 spurious Stage 4b runs on lc-03 & lc-06. During early r3 tuning, dev-06 also regressed once and Stage 4 hit a 203k-char repetition loop.",
    exactBeforeExcerpt:
      "V3 r2 Stage 4 (v3-stage-4-r2): Checked identities & causation, but gave no disjoint location/entity non-contradiction rule and used free JSON mode without responseSchema.",
    exactAfterExcerpt:
      "V3 r3 Stage 4 (v3-stage-4-r3): \"DISJOINT ENTITY / LOCATION / PRODUCT RULE: Information about entity, product, or location A does NOT contradict an assertion about B unless the source explicitly links them... LOGICAL INVARIANT: Strictly forbidden to set evidenceMatchesClaimScope: false with 'Supported' or 'Contradicted'.\" + OpenAPI responseSchema.",
    whyChanged:
      "Separates three concerns cleanly: (1) Prompt rules reject disjoint A-vs-B conflation and unlinked source titles ('our pm'); (2) Model config adds V3_RESPONSE_SCHEMAS & maxOutputTokens: 4096; (3) Software guards add validateAndNormalizeStage4, SchemaValidationError (HTTP 502), and confidence scope gating.",
    recordedRetest:
      "V3_r3 achieved 3/3 PASS on targeted long-context (lc-03, lc-06, lc-07 C3 fixed to Insufficient Evidence, 0 spurious Stage 4b triggers on lc-03/06), 4/4 PASS (8/8 verdicts) on unseen 1.4k–2.6k cases, and 6/6 PASS on frozen development regression (dev-06 passed cleanly on retest).",
    remainingLimitation:
      "V3_r3 consumes more tokens than V2 (~82.9k across the 3 targeted LC cases), relies on 5–6 sequential calls, and has not been run on the 7 held_out cases.",
  },
];
