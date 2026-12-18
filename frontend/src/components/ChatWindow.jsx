import { useEffect, useRef, useState } from "react";
import axios from "axios";
import ReactMarkdown from "react-markdown";
import {
  Send,
  ShieldAlert,
  Sparkles,
  Loader2,
  ShieldCheck,
  Copy,
  Check,
  Trash2,
  FileText,
  Bot,
} from "lucide-react";
import { fetchChatSuggestions, queryKnowledgeBase } from "../services/api";
import CitationCard from "./CitationCard";

const ROLE_FILTERS = {
  employee: '["employee"]',
  hr: '["employee", "hr"]',
  admin: '["employee", "hr", "admin"]',
};

const GUARDRAIL_TIPS = {
  employee:
    "Demo tip: Switch persona to HR or Admin to test elevated document access.",
  hr: "Demo tip: Switch persona to Admin to test elevated document access.",
  admin: "No matching information exists in the indexed knowledge base.",
};

const INITIAL_MESSAGES_BY_ROLE = {
  employee: [],
  hr: [],
  admin: [],
};

const TIER_BADGE_STYLES = {
  employee: "bg-sky-50 border-sky-200 text-sky-700",
  hr: "bg-amber-50 border-amber-200 text-amber-700",
  admin: "bg-emerald-50 border-emerald-200 text-emerald-700",
};

export default function ChatWindow({ user, docsKey = "" }) {
  const [messagesByRole, setMessagesByRole] = useState(INITIAL_MESSAGES_BY_ROLE);
  const [suggestionsByRole, setSuggestionsByRole] = useState(INITIAL_MESSAGES_BY_ROLE);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const bottomRef = useRef(null);
  const abortControllerRef = useRef(null);

  const activeRole = user?.role || "employee";
  const messages = messagesByRole[activeRole] || [];
  const suggestions = suggestionsByRole[activeRole] || [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoading(false);
  }, [user?.role]);

  useEffect(() => {
    if (!user) {
      setMessagesByRole(INITIAL_MESSAGES_BY_ROLE);
      setSuggestionsByRole(INITIAL_MESSAGES_BY_ROLE);
    }
  }, [user]);

  useEffect(() => {
    if (!user?.role) return;
    const roleForRequest = user.role;
    const controller = new AbortController();
    setSuggestionsLoading(true);

    fetchChatSuggestions(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSuggestionsByRole((prev) => ({
            ...prev,
            [roleForRequest]: res?.questions || [],
          }));
        }
      })
      .catch((err) => {
        if (
          axios.isCancel(err) ||
          err.name === "CanceledError" ||
          err.code === "ERR_CANCELED" ||
          controller.signal.aborted
        ) {
          return;
        }
        setSuggestionsByRole((prev) => ({
          ...prev,
          [roleForRequest]: [],
        }));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSuggestionsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [user?.role, docsKey]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  const sendQuery = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const requestRole = user?.role || "employee";
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const userMsg = {
      id: Date.now(),
      sender: "user",
      text: trimmed,
      role: requestRole,
    };
    setMessagesByRole((prev) => ({
      ...prev,
      [requestRole]: [...(prev[requestRole] || []), userMsg],
    }));
    setInput("");
    setLoading(true);
    const startedAt = performance.now();

    try {
      const res = await queryKnowledgeBase(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      const latencyMs = Math.round(performance.now() - startedAt);
      setMessagesByRole((prev) => ({
        ...prev,
        [requestRole]: [
          ...(prev[requestRole] || []),
          {
            id: Date.now() + 1,
            sender: "assistant",
            text: res.answer,
            citations: res.citations || [],
            accessDenied: Boolean(res.access_denied),
            latencyMs,
          },
        ],
      }));
    } catch (err) {
      if (
        axios.isCancel(err) ||
        err.name === "CanceledError" ||
        err.code === "ERR_CANCELED" ||
        controller.signal.aborted
      ) {
        return;
      }
      setMessagesByRole((prev) => ({
        ...prev,
        [requestRole]: [
          ...(prev[requestRole] || []),
          {
            id: Date.now() + 1,
            sender: "assistant",
            text:
              err.response?.data?.detail ||
              "Request failed. Check that the FastAPI server and API key are configured.",
            citations: [],
            accessDenied: true,
          },
        ],
      }));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuery(input);
  };

  const activeFilter = ROLE_FILTERS[user?.role] || ROLE_FILTERS.employee;

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-slate-50 bg-grid-light md:h-screen">
      {/* Top Security Telemetry Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200 px-5 sm:px-8 py-3.5 shrink-0">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Enterprise Knowledge Search
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200/80 text-[10px] font-semibold text-indigo-700">
                <ShieldCheck className="h-3 w-3" />
                RBAC Enforced
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              Qdrant filter:{" "}
              <span className="text-slate-800 font-medium">
                access_level ∈ {activeFilter}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setMessagesByRole((prev) => ({
                    ...prev,
                    [activeRole]: [],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Chat
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Conversation Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <div className="mt-6 sm:mt-12 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700 mb-3">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  Interactive RBAC Verification
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  Zero-Trust Document Retrieval
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed max-w-2xl">
                  Select a suggested question generated from your{" "}
                  <span className="font-semibold text-slate-800 uppercase">
                    {activeRole}
                  </span>{" "}
                  knowledge base or ask your own question below.
                </p>

                {suggestionsLoading && suggestions.length === 0 ? (
                  <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                    <span>
                      Generating role-scoped suggestions from indexed PDFs...
                    </span>
                  </div>
                ) : suggestions.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
                    No indexed documents are currently accessible for{" "}
                    <span className="font-mono font-semibold text-slate-700">
                      {activeRole}
                    </span>
                    . Upload a PDF or ask a custom question below.
                  </div>
                ) : (
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {suggestions.map((item) => {
                      const tierStyle =
                        TIER_BADGE_STYLES[item.access_level] ||
                        TIER_BADGE_STYLES.employee;
                      return (
                        <button
                          key={`${item.chunk_id}-${item.question}`}
                          type="button"
                          disabled={loading}
                          onClick={() => sendQuery(item.question)}
                          className="group text-left rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-indigo-300 hover:shadow-sm p-4 transition-all disabled:opacity-50"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 truncate">
                              <FileText className="h-3 w-3 shrink-0 text-indigo-500" />
                              <span className="truncate">{item.filename}</span>
                            </span>
                            <span
                              className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${tierStyle}`}
                            >
                              {item.access_level}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 group-hover:text-indigo-700 leading-relaxed transition-colors">
                            {item.question}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.sender === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-slate-900 text-white px-4 py-3 text-sm leading-relaxed shadow-sm">
                      {msg.text}
                    </div>
                  </div>
                );
              }

              if (msg.accessDenied || !msg.citations?.length) {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="max-w-2xl w-full rounded-2xl border border-amber-300/90 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-sm">
                      <div className="flex items-start gap-3">
                        <div className="h-8 w-8 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                          <ShieldAlert className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs uppercase tracking-wider text-amber-800">
                              Access Guardrail Triggered
                            </span>
                            {msg.latencyMs && (
                              <span className="text-[11px] font-mono text-amber-700/80">
                                {msg.latencyMs}ms
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-amber-900">
                            {msg.text}
                          </p>
                          <p className="mt-2 text-[11px] text-amber-800/80">
                            {GUARDRAIL_TIPS[activeRole] || GUARDRAIL_TIPS.employee}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-3xl w-full space-y-3">
                    <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200/90 shadow-sm overflow-hidden">
                      {/* Assistant Metadata Strip */}
                      <div className="px-4 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[11px] font-medium text-slate-600">
                          <Bot className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Verified RAG Response</span>
                          <span className="text-slate-300">•</span>
                          <span className="font-mono text-slate-500">
                            {msg.citations.length}{" "}
                            {msg.citations.length === 1 ? "source" : "sources"}
                          </span>
                          {msg.latencyMs && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span className="font-mono text-slate-500">
                                {msg.latencyMs}ms
                              </span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>

                      <div className="px-5 py-4 text-sm text-slate-800 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_li]:my-0.5 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_code]:font-mono [&_code]:text-xs [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded">
                        <ReactMarkdown>{msg.text}</ReactMarkdown>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {msg.citations.map((cit, idx) => (
                        <CitationCard key={`${msg.id}-${idx}`} citation={cit} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white border border-slate-200 px-4 py-3 text-xs font-medium text-slate-600 shadow-sm">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>
                  Filtering Qdrant vectors for{" "}
                  <span className="font-mono font-semibold text-slate-800">
                    {user?.role}
                  </span>{" "}
                  &amp; synthesizing answer...
                </span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Quick Prompt Strip (when chat is active) */}
      {messages.length > 0 && suggestions.length > 0 && (
        <div className="px-4 sm:px-8 pb-2 shrink-0">
          <div className="max-w-4xl mx-auto flex items-center gap-1.5 overflow-x-auto pb-1">
            {suggestions.map((item) => (
              <button
                key={`${item.chunk_id}-${item.question}`}
                type="button"
                disabled={loading}
                onClick={() => sendQuery(item.question)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700 transition-colors disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3 text-indigo-400" />
                {item.question}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sticky Composer */}
      <form
        onSubmit={handleSubmit}
        className="bg-white/90 backdrop-blur-md border-t border-slate-200 px-4 sm:px-8 py-4 shrink-0"
      >
        <div className="max-w-4xl mx-auto flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask as ${user?.role?.toUpperCase()} about policies, compensation, or financials...`}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-40 transition-colors shadow-sm"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Ask</span>
          </button>
        </div>
      </form>
    </main>
  );
}
