import { FileText } from "lucide-react";

export default function CitationCard({ citation }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 font-medium text-slate-800">
        <span className="inline-flex items-center gap-1.5 truncate">
          <FileText className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <span className="truncate">{citation.filename}</span>
        </span>
        <span className="shrink-0 text-[11px] text-slate-500">
          Page {citation.page} • {(citation.score * 100).toFixed(0)}%
        </span>
      </div>
      {citation.snippet && (
        <p className="mt-1.5 text-slate-600 line-clamp-2 leading-relaxed">
          {citation.snippet}
        </p>
      )}
    </div>
  );
}
