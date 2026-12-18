import { useState } from "react";
import { FileText, ChevronDown, ChevronUp } from "lucide-react";

export default function CitationCard({ citation }) {
  const [expanded, setExpanded] = useState(false);
  const scorePct = Math.min(100, Math.max(0, Math.round((citation.score || 0) * 100)));

  const scoreColor =
    scorePct >= 75
      ? "bg-emerald-500"
      : scorePct >= 50
        ? "bg-indigo-500"
        : "bg-amber-500";

  return (
    <button
      type="button"
      onClick={() => setExpanded((prev) => !prev)}
      className="w-full text-left rounded-xl border border-slate-200/90 bg-white hover:border-indigo-300 hover:shadow-sm p-3 text-xs transition-all"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 min-w-0">
          <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
          <span className="truncate" title={citation.filename}>
            {citation.filename}
          </span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono font-medium text-slate-600">
            p.{citation.page}
          </span>
          <span className="text-[11px] font-mono font-semibold text-slate-700">
            {scorePct}%
          </span>
          {citation.snippet &&
            (expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            ))}
        </div>
      </div>

      {/* Relevance bar */}
      <div className="mt-2 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full ${scoreColor}`}
          style={{ width: `${scorePct}%` }}
        />
      </div>

      {citation.snippet && (
        <p
          className={`mt-2 text-slate-600 leading-relaxed ${
            expanded ? "whitespace-pre-line" : "line-clamp-2"
          }`}
        >
          {citation.snippet}
        </p>
      )}
    </button>
  );
}
