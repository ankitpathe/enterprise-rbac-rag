import { useState } from "react";
import { FileText, LogOut, Plus, RefreshCw, Shield } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import UploadModal from "./UploadModal";

const ROLE_STYLES = {
  employee: {
    pill: "bg-blue-50 text-blue-700 border-blue-200",
    label: "Employee",
  },
  hr: {
    pill: "bg-amber-50 text-amber-700 border-amber-200",
    label: "HR",
  },
  admin: {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
    label: "Admin",
  },
};

export default function Sidebar({ documents, docsLoading, onRefreshDocs }) {
  const { user, logout } = useAuth();
  const [uploadOpen, setUploadOpen] = useState(false);

  const canUpload = user?.role === "hr" || user?.role === "admin";
  const roleStyle = ROLE_STYLES[user?.role] || ROLE_STYLES.employee;

  return (
    <aside className="w-full md:w-80 shrink-0 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col">
      <div className="p-5 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 leading-tight">
              NexaTech Hub
            </h1>
            <p className="text-[11px] text-slate-500">RBAC Knowledge Engine</p>
          </div>
        </div>

        <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 truncate">
                {user?.name}
              </div>
              <div className="text-xs text-slate-500">{user?.user_id}</div>
            </div>
            <span
              className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${roleStyle.pill}`}
            >
              {roleStyle.label}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Switch Role / Logout
          </button>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Upload Document
          </button>
        )}
      </div>

      <div className="p-5 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Accessible Knowledge Base
          </h2>
          <button
            type="button"
            onClick={onRefreshDocs}
            title="Refresh documents"
            className="p-1 rounded hover:bg-slate-100 text-slate-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${docsLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {documents.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
            No indexed documents visible for your role. Run{" "}
            <code className="font-mono text-slate-700">seed_data.py</code> or upload a PDF.
          </p>
        ) : (
          <ul className="space-y-2">
            {documents.map((doc) => {
              const docBadge = ROLE_STYLES[doc.access_level] || ROLE_STYLES.employee;
              return (
                <li
                  key={`${doc.access_level}-${doc.filename}`}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/60"
                >
                  <div className="flex items-start gap-2.5">
                    <FileText className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900 truncate" title={doc.filename}>
                        {doc.filename}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${docBadge.pill}`}
                        >
                          {doc.access_level}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {doc.page_count}p • {doc.chunk_count} chunks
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
          userRole={user.role}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            setUploadOpen(false);
            onRefreshDocs();
          }}
        />
      )}
    </aside>
  );
}
