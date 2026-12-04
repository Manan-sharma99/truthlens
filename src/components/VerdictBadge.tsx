import type { ConfidenceLevel, Verdict } from "@/lib/types";

const VERDICT_STYLES: Record<Verdict, string> = {
  Supported:
    "bg-emerald-50 text-emerald-800 border-emerald-200",
  Contradicted:
    "bg-rose-50 text-rose-800 border-rose-200",
  "Conflicting Evidence":
    "bg-amber-50 text-amber-800 border-amber-200",
  "Insufficient Evidence":
    "bg-stone-100 text-stone-700 border-stone-300",
};

const CONFIDENCE_STYLES: Record<ConfidenceLevel, string> = {
  High: "bg-indigo-50 text-indigo-800 border-indigo-200",
  Medium: "bg-slate-100 text-slate-700 border-slate-200",
  Low: "bg-stone-100 text-stone-600 border-stone-200",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${VERDICT_STYLES[verdict]}`}
    >
      {verdict}
    </span>
  );
}

export function ConfidenceBadge({
  confidence,
  reason,
}: {
  confidence: ConfidenceLevel;
  reason?: string;
}) {
  return (
    <span
      title={reason}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${CONFIDENCE_STYLES[confidence]}`}
    >
      Confidence: {confidence}
    </span>
  );
}
