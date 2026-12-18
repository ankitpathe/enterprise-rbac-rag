import { useState } from "react";
import { ShieldCheck, Users, UserCheck, Lock, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ROLE_CARDS = [
  {
    role: "employee",
    label: "Login as Employee",
    subtitle: "Alex Rivera • Standard Access",
    scope: "Employee Handbook & general policies only",
    icon: Users,
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    buttonClass: "border-slate-200 hover:border-blue-400 hover:bg-blue-50/40",
  },
  {
    role: "hr",
    label: "Login as HR",
    subtitle: "Priya Sharma • HR & People Ops",
    scope: "Employee + HR Compensation & Appraisal docs",
    icon: UserCheck,
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    buttonClass: "border-slate-200 hover:border-amber-400 hover:bg-amber-50/40",
  },
  {
    role: "admin",
    label: "Login as Admin",
    subtitle: "Jordan Vance • Executive Admin",
    scope: "Full access: Employee, HR & Board Financials",
    icon: ShieldCheck,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    buttonClass: "border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40",
  },
];

export default function Login() {
  const { login, loading } = useAuth();
  const [error, setError] = useState("");

  const handleLogin = async (role) => {
    setError("");
    try {
      await login(role);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to reach NexaTech API. Ensure FastAPI is running on port 8000."
      );
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              NexaTech Knowledge Hub
            </h1>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Enterprise RBAC RAG Search Engine
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 mt-4 mb-6 leading-relaxed">
          Select a demo persona to issue a signed JWT and test strict
          vector-database metadata pre-filtering across security tiers.
        </p>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-3">
          {ROLE_CARDS.map(({ role, label, subtitle, scope, icon: Icon, badgeClass, buttonClass }) => (
            <button
              key={role}
              type="button"
              disabled={loading}
              onClick={() => handleLogin(role)}
              className={`w-full text-left rounded-xl border p-4 transition-all flex items-center justify-between gap-4 disabled:opacity-50 ${buttonClass}`}
            >
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-lg border ${badgeClass}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-slate-900 text-sm">{label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{subtitle}</div>
                  <div className="text-xs text-slate-600 mt-1">{scope}</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
          <span>Vector Pre-Filter: Qdrant MatchAny</span>
          <span>Auth: HS256 JWT</span>
        </div>
      </div>
    </div>
  );
}
