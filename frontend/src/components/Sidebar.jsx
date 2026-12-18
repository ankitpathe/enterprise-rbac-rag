import { useEffect, useState } from "react";
import {
  FileText,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Lock,
  Layers,
  Trash2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { deleteDocument } from "../services/api";
import UploadModal from "./UploadModal";

const ROLE_STYLES = {
  employee: {
    pill: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    docPill: "bg-sky-500/10 text-sky-300 border-sky-500/25",
    avatar: "from-sky-500 to-blue-600",
    label: "Employee",
    tier: "Tier 1",
    bars: 1,
  },
  hr: {
    pill: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    docPill: "bg-amber-500/10 text-amber-300 border-amber-500/25",
    avatar: "from-amber-500 to-orange-600",
    label: "HR",
    tier: "Tier 2",
    bars: 2,
  },
  admin: {
    pill: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    docPill: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
    avatar: "from-emerald-500 to-teal-600",
    label: "Admin",
    tier: "Tier 3",
    bars: 3,
  },
};

const QUICK_ROLES = [
  { id: "employee", label: "Employee" },
  { id: "hr", label: "HR" },
  { id: "admin", label: "Admin" },
];

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "U";
}

export default function Sidebar({ documents, docsLoading, onRefreshDocs }) {
  const { user, login, logout, loading: authLoading } = useAuth();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    setUploadOpen(false);
    setDeleteTarget(null);
    setDeleteError("");
  }, [user?.role]);

  const canUpload = user?.role === "hr" || user?.role === "admin";
  const canDeleteDoc = (docLevel) =>
    user?.role === "admin" || (user?.role === "hr" && docLevel !== "admin");
  const roleStyle = ROLE_STYLES[user?.role] || ROLE_STYLES.employee;
  const totalChunks = documents.reduce((acc, d) => acc + (d.chunk_count || 0), 0);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteDocument(deleteTarget.filename, deleteTarget.access_level);
      setDeleteTarget(null);
      onRefreshDocs();
    } catch (err) {
      setDeleteError(
        err.response?.data?.detail || "Failed to permanently delete document."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <aside className="w-full md:w-80 lg:w-[340px] shrink-0 bg-slate-950 text-slate-100 border-b md:border-b-0 md:border-r border-slate-800/80 flex flex-col md:h-screen">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-glow">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight leading-tight">
                NexaTech Hub
              </h1>
              <p className="text-[11px] font-mono text-slate-400">
                RBAC Knowledge Engine
              </p>
            </div>
          </div>
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-mono text-emerald-300"
            title="JWT + Qdrant RBAC active"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            LIVE
          </span>
        </div>

        {/* Active Identity Card */}
        <div className="mt-4 p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`h-9 w-9 rounded-xl bg-gradient-to-br ${roleStyle.avatar} text-white text-xs font-bold flex items-center justify-center shrink-0`}
              >
                {getInitials(user?.name)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">
                  {user?.name}
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {user?.user_id}
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border shrink-0 ${roleStyle.pill}`}
            >
              {roleStyle.label}
            </span>
          </div>

          {/* Clearance Meter */}
          <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              Clearance: <span className="text-slate-200 font-medium">{roleStyle.tier}</span>
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((step) => (
                <span
                  key={step}
                  className={`h-1.5 w-4 rounded-full ${
                    step <= roleStyle.bars ? "bg-indigo-400" : "bg-slate-800"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Instant 1-Click Role Switcher */}
          <div className="mt-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Quick Switch Persona
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {QUICK_ROLES.map((r) => {
                const active = user?.role === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={authLoading || active}
                    onClick={() => login(r.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                      active
                        ? "bg-slate-800 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                    } disabled:cursor-default`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-950/60 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out to Portal
          </button>
        </div>

        {/* Upload CTA */}
        {canUpload ? (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 transition-colors shadow-glow"
          >
            <Plus className="h-4 w-4" />
            Upload &amp; Index PDF
          </button>
        ) : (
          <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-400">
            <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span>PDF ingestion restricted to HR &amp; Admin roles</span>
          </div>
        )}
      </div>

      {/* Knowledge Base List */}
      <div className="p-5 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Accessible Knowledge Base
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {documents.length} {documents.length === 1 ? "doc" : "docs"} •{" "}
              {totalChunks} vectors
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshDocs}
            title="Refresh documents"
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${docsLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {documents.length === 0 ? (
          <div className="text-xs text-slate-400 bg-slate-900/60 border border-dashed border-slate-800 rounded-xl p-4 leading-relaxed">
            No indexed documents visible for your role. Run{" "}
            <code className="font-mono text-indigo-300">seed_data.py</code> or
            upload a PDF as HR/Admin.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {documents.map((doc) => {
              const docBadge = ROLE_STYLES[doc.access_level] || ROLE_STYLES.employee;
              const deletable = canDeleteDoc(doc.access_level);
              return (
                <li
                  key={`${doc.access_level}-${doc.filename}`}
                  className="group p-3 rounded-xl border border-slate-800/90 bg-slate-900/70 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 rounded-lg bg-slate-800/80 text-indigo-300 shrink-0 mt-0.5">
                      <FileText className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className="text-xs font-medium text-slate-100 truncate"
                          title={doc.filename}
                        >
                          {doc.filename}
                        </div>
                        {deletable && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError("");
                              setDeleteTarget(doc);
                            }}
                            title={`Permanently delete ${doc.filename}`}
                            className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${docBadge.docPill}`}
                        >
                          {doc.access_level}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                          <Layers className="h-3 w-3 text-slate-500" />
                          {doc.page_count}p • {doc.chunk_count}c
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {uploadOpen && (
        <UploadModal
          key={user.role}
          userRole={user.role}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            setUploadOpen(false);
            onRefreshDocs();
          }}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl p-6">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Permanently Delete Document?
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  This will permanently purge{" "}
                  <span className="font-semibold text-slate-900 break-all">
                    {deleteTarget.filename}
                  </span>{" "}
                  ({deleteTarget.chunk_count} vector{" "}
                  {deleteTarget.chunk_count === 1 ? "chunk" : "chunks"} in{" "}
                  <span className="uppercase font-semibold">
                    {deleteTarget.access_level}
                  </span>{" "}
                  tier) from Qdrant. This action cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 transition-colors"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Purging Vectors...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Permanently
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
