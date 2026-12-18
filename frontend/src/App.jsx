import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useAuth } from "./context/AuthContext";
import { fetchDocuments } from "./services/api";
import Login from "./components/Login";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";

export default function App() {
  const { user, token } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const docsAbortRef = useRef(null);

  const loadDocuments = useCallback(async () => {
    if (!token) {
      setDocuments([]);
      return;
    }
    if (docsAbortRef.current) {
      docsAbortRef.current.abort();
    }
    const controller = new AbortController();
    docsAbortRef.current = controller;
    setDocsLoading(true);
    try {
      const docs = await fetchDocuments(controller.signal);
      if (!controller.signal.aborted) {
        setDocuments(docs);
      }
    } catch (err) {
      if (
        axios.isCancel(err) ||
        err.name === "CanceledError" ||
        err.code === "ERR_CANCELED" ||
        controller.signal.aborted
      ) {
        return;
      }
      setDocuments([]);
    } finally {
      if (docsAbortRef.current === controller) {
        docsAbortRef.current = null;
        setDocsLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    loadDocuments();
    return () => {
      if (docsAbortRef.current) {
        docsAbortRef.current.abort();
      }
    };
  }, [loadDocuments, user?.role]);

  if (!user || !token) {
    return <Login />;
  }

  const docsKey = documents
    .map((d) => `${d.access_level}:${d.filename}:${d.chunk_count}`)
    .join("|");

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <Sidebar
        documents={documents}
        docsLoading={docsLoading}
        onRefreshDocs={loadDocuments}
      />
      <ChatWindow user={user} docsKey={docsKey} />
    </div>
  );
}
