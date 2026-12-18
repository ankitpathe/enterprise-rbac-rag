import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./context/AuthContext";
import { fetchDocuments } from "./services/api";
import Login from "./components/Login";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";

export default function App() {
  const { user, token } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!token) return;
    setDocsLoading(true);
    try {
      const docs = await fetchDocuments();
      setDocuments(docs);
    } catch {
      setDocuments([]);
    } finally {
      setDocsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments, user?.role]);

  if (!user || !token) {
    return <Login />;
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <Sidebar
        documents={documents}
        docsLoading={docsLoading}
        onRefreshDocs={loadDocuments}
      />
      <ChatWindow user={user} />
    </div>
  );
}
