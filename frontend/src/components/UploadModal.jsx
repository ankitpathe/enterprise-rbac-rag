import { useState } from "react";
import { Upload, X, FileText, ShieldCheck, Loader2 } from "lucide-react";
import { uploadDocument } from "../services/api";

const TIER_META = {
  employee: {
    label: "Employee",
    desc: "Visible to all authenticated staff",
    active: "border-sky-500 bg-sky-50/70 text-sky-900 ring-2 ring-sky-500/20",
  },
  hr: {
    label: "HR",
    desc: "Restricted to HR & Admin roles",
    active: "border-amber-500 bg-amber-50/70 text-amber-900 ring-2 ring-amber-500/20",
  },
  admin: {
    label: "Admin",
    desc: "Executive & Board-only clearance",
    active: "border-emerald-500 bg-emerald-50/70 text-emerald-900 ring-2 ring-emerald-500/20",
  },
};

export default function UploadModal({ userRole, onClose, onUploaded }) {
  const [file, setFile] = useState(null);
  const [accessLevel, setAccessLevel] = useState("employee");
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const allowedLevels =
    userRole === "admin" ? ["employee", "hr", "admin"] : ["employee", "hr"];

  const handleFilePick = (picked) => {
    if (!picked) return;
    if (picked.type !== "application/pdf" && !picked.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are supported for chunking and indexing.");
      return;
    }
    setError("");
    setFile(picked);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError("Please select or drop a PDF file.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await uploadDocument(file, accessLevel);
      onUploaded();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to upload and index PDF.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Ingest &amp; Index Knowledge PDF
              </h3>
              <p className="text-[11px] text-slate-500">
                Chunks are tagged with RBAC metadata in Qdrant
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Dropzone */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Source Document (PDF)
            </label>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFilePick(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
                dragOver
                  ? "border-indigo-500 bg-indigo-50/50"
                  : file
                    ? "border-emerald-300 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => handleFilePick(e.target.files?.[0])}
                className="hidden"
              />
              {file ? (
                <div className="flex items-center gap-3 text-left">
                  <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {file.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {(file.size / 1024).toFixed(1)} KB • Click to replace
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-slate-400 mb-2" />
                  <div className="text-xs font-medium text-slate-700">
                    Drop a PDF here, or <span className="text-indigo-600 underline">browse</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Parsed page-by-page &amp; embedded into Qdrant
                  </div>
                </>
              )}
            </label>
          </div>

          {/* Visual Tier Selector */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
              Access Level (RBAC Tier)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {allowedLevels.map((lvl) => {
                const meta = TIER_META[lvl];
                const isSelected = accessLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setAccessLevel(lvl)}
                    className={`text-left rounded-xl border p-3 transition-all ${
                      isSelected
                        ? meta.active
                        : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                    }`}
                  >
                    <div className="text-xs font-bold uppercase tracking-wide">
                      {meta.label}
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5 leading-snug">
                      {meta.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !file}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Indexing Vectors...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Upload &amp; Index
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
