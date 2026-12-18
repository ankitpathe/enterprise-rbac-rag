import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nexatech_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function loginWithRole(role) {
  const { data } = await api.post("/api/auth/login", { role });
  return data;
}

export async function fetchDocuments(signal) {
  const { data } = await api.get("/api/documents", { signal });
  return data;
}

export async function uploadDocument(file, accessLevel) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("access_level", accessLevel);
  const { data } = await api.post("/api/documents/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120000,
  });
  return data;
}

export async function queryKnowledgeBase(query, signal) {
  const { data } = await api.post("/api/chat/query", { query }, { signal });
  return data;
}

export async function fetchChatSuggestions(signal) {
  const { data } = await api.get("/api/chat/suggestions", { signal });
  return data;
}

export async function deleteDocument(filename, accessLevel) {
  const { data } = await api.delete("/api/documents", {
    params: { filename, access_level: accessLevel },
  });
  return data;
}

export default api;
