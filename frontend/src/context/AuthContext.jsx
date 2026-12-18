import { createContext, useContext, useState } from "react";
import { loginWithRole } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("nexatech_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem("nexatech_token"));
  const [loading, setLoading] = useState(false);

  const login = async (role) => {
    setLoading(true);
    try {
      const data = await loginWithRole(role);
      localStorage.setItem("nexatech_token", data.access_token);
      localStorage.setItem("nexatech_user", JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("nexatech_token");
    localStorage.removeItem("nexatech_user");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
