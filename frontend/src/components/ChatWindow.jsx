import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Send, ShieldAlert, Sparkles, Loader2 } from "lucide-react";
import { queryKnowledgeBase } from "../services/api";
import CitationCard from "./CitationCard";

const SUGGESTED_QUESTIONS = [
  { label: "WFH policy (Employee)", query: "What is the WFH policy?" },
  { label: "Bonus & allowances (2026)", query: "List every bonus and allowance mentioned in NexaTech documents for 2026, with exact amounts or percentages." },
  { label: "Salary bands (HR)", query: "What are the engineering salary bands?" },
  { label: "Q4 revenue (Admin)", query: "What was Q4 2026 revenue and profit margin?" },
];

export default function ChatWindow({ user }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const sendQuery = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg = { id: Date.now(), sender: "user", text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await queryKnowledgeBase(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "assistant",
          text: res.answer,
          citations: res.citations || [],
          accessDenied: Boolean(res.access_denied),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "assistant",
          text:
            err.response?.data?.detail ||
            "Request failed. Check that the FastAPI server and API key are configured.",
          citations: [],
          accessDenied: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuery(input);
  };

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-slate-50 h-screen">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Enterprise Knowledge Search
            </h2>
            <p className="text-xs text-slate-500">
              Pre-filtered at Qdrant vector search for role:{" "}
              <span className="font-semibold text-slate-700 uppercase">{user?.role}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((item) => (
              <button
                key={item.query}
                type="button"
                disabled={loading}
                onClick={() => sendQuery(item.query)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs text-slate-700 hover:border-slate-400 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3 text-slate-400" />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto mt-16 text-center bg-white border border-slate-200 rounded-2xl p-8">
            <h3 className="text-base font-semibold text-slate-900">
              Test RBAC Document Retrieval
            </h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Click any suggested prompt above or ask a question below. Queries
              outside your role&apos;s security clearance are blocked before the
              LLM is ever invoked.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.sender === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-slate-900 text-white px-4 py-3 text-sm leading-relaxed">
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.accessDenied || !msg.citations?.length) {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-900 flex items-start gap-3">
                    <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-xs uppercase tracking-wider text-amber-800 mb-1">
                        Access Guardrail Triggered
                      </div>
                      <p className="leading-relaxed">{msg.text}</p>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-2xl w-full space-y-2.5">
                  <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200 px-4 py-3.5 text-sm text-slate-800 leading-relaxed shadow-2xs [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_li]:my-0.5 [&_p]:my-1.5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_strong]:font-semibold">
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
            <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2.5 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              Searching authorized Qdrant vectors...
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border-t border-slate-200 px-6 py-4"
      >
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about NexaTech policies, compensation, or financials..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </div>
      </form>
    </main>
  );
}
