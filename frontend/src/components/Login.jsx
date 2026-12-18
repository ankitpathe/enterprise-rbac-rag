import { useState } from "react";
import {
  ShieldCheck,
  Users,
  UserCheck,
  Lock,
  ArrowRight,
  Database,
  KeyRound,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ROLE_CARDS = [
  {
    role: "employee",
    name: "Alex Rivera",
    title: "Software Engineer",
    tier: "Tier 1",
    bars: 1,
    scope: "Employee Handbook & general workplace policies",
    filterValue: '["employee"]',
    icon: Users,
    accent: "text-sky-600 bg-sky-50 border-sky-200",
    ring: "hover:border-sky-400 hover:shadow-md hover:shadow-sky-500/5",
    pill: "bg-sky-50 text-sky-700 border-sky-200",
  },
  {
    role: "hr",
    name: "Priya Sharma",
    title: "HR & People Ops Lead",
    tier: "Tier 2",
    bars: 2,
    scope: "Employee docs + HR Compensation & Appraisal policies",
    filterValue: '["employee", "hr"]',
    icon: UserCheck,
    accent: "text-amber-600 bg-amber-50 border-amber-200",
    ring: "hover:border-amber-400 hover:shadow-md hover:shadow-amber-500/5",
    pill: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    role: "admin",
    name: "Jordan Vance",
    title: "VP of Operations (Admin)",
    tier: "Tier 3",
    bars: 3,
    scope: "Full clearance: Employee, HR & Board Financial Reports",
    filterValue: '["employee", "hr", "admin"]',
    icon: ShieldCheck,
    accent: "text-emerald-600 bg-emerald-50 border-emerald-200",
    ring: "hover:border-emerald-400 hover:shadow-md hover:shadow-emerald-500/5",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

const MATRIX_ROWS = [
  { doc: "Employee Handbook", employee: true, hr: true, admin: true },
  { doc: "HR Compensation & Bands", employee: false, hr: true, admin: true },
  { doc: "Board Financial Report", employee: false, hr: false, admin: true },
];

export default function Login() {
  const { login, loading } = useAuth();
  const [activeRole, setActiveRole] = useState(null);
  const [error, setError] = useState("");

  const handleLogin = async (role) => {
    setError("");
    setActiveRole(role);
    try {
      await login(role);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to reach NexaTech API. Ensure FastAPI is running on port 8000."
      );
    } finally {
      setActiveRole(null);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50">
      {/* Left Hero / Architecture Panel */}
      <section className="lg:col-span-6 bg-slate-950 text-slate-100 bg-grid-dark relative overflow-hidden flex flex-col justify-between p-8 sm:p-12 lg:p-14">
        <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-indigo-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Zero-Trust Vector Retrieval
          </div>

          <div className="mt-8 flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-glow">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                NexaTech Knowledge Hub
              </h1>
              <p className="text-xs font-mono uppercase tracking-widest text-slate-400 mt-0.5">
                Enterprise RBAC RAG Engine
              </p>
            </div>
          </div>

          <p className="mt-6 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
            Ask natural-language questions across internal company PDFs with{" "}
            <span className="text-white font-medium">
              strict vector-level access control
            </span>
            . Unauthorized chunks are filtered inside Qdrant before the LLM ever
            sees context.
          </p>

          {/* RBAC Clearance Matrix */}
          <div className="mt-8 rounded-2xl border border-white/10 bg-slate-900/70 backdrop-blur-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                RBAC Clearance Matrix
              </span>
              <span className="text-[11px] font-mono text-indigo-300">
                Qdrant MatchAny
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="pb-2.5 font-medium">Document Tier</th>
                    <th className="pb-2.5 font-medium text-center">Employee</th>
                    <th className="pb-2.5 font-medium text-center">HR</th>
                    <th className="pb-2.5 font-medium text-center">Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.doc}>
                      <td className="py-2.5 font-medium text-slate-200">
                        {row.doc}
                      </td>
                      {[row.employee, row.hr, row.admin].map((allowed, idx) => (
                        <td key={idx} className="py-2.5 text-center">
                          {allowed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 inline-block" />
                          ) : (
                            <XCircle className="h-4 w-4 text-slate-600 inline-block" />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono">
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-indigo-400" />
            Qdrant Pre-Filtering
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
            HS256 Signed JWT
          </span>
        </div>
      </section>

      {/* Right Persona Selector */}
      <section className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-grid-light">
        <div className="w-full max-w-lg">
          <div className="mb-7">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Select a Demo Persona
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Authenticate as any role to issue a signed JWT and inspect how
              retrieval &amp; guardrails adapt in real time.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-3.5">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              const isSigningIn = loading && activeRole === card.role;

              return (
                <button
                  key={card.role}
                  type="button"
                  disabled={loading}
                  onClick={() => handleLogin(card.role)}
                  className={`group w-full text-left rounded-2xl border border-slate-200 bg-white p-5 transition-all duration-200 flex items-center justify-between gap-4 disabled:opacity-60 ${card.ring}`}
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${card.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 text-sm sm:text-base">
                          {card.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-full border ${card.pill}`}
                        >
                          {card.tier} • {card.role}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {card.title}
                      </div>
                      <div className="text-xs text-slate-700 mt-2">
                        {card.scope}
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="flex items-center gap-1" title={`${card.bars}/3 clearance`}>
                          {[1, 2, 3].map((step) => (
                            <span
                              key={step}
                              className={`h-1.5 w-4 rounded-full ${
                                step <= card.bars
                                  ? "bg-slate-900"
                                  : "bg-slate-200"
                              }`}
                            />
                          ))}
                        </div>
                        <code className="text-[11px] font-mono text-slate-500">
                          filter: {card.filterValue}
                        </code>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-slate-400 group-hover:text-slate-900 group-hover:translate-x-0.5 transition-all">
                    {isSigningIn ? (
                      <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                    ) : (
                      <ArrowRight className="h-5 w-5" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
