import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "../api";
import { reconnectSocket } from "../socket";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the session from a stored token.
  useEffect(() => {
    if (!getToken()) return setLoading(false);
    api("/me")
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(username, password) {
    const data = await api("/auth/login", { method: "POST", body: { username, password } });
    setToken(data.token);
    setUser(data.user);
    reconnectSocket();
  }

  async function register(form) {
    const data = await api("/auth/register", { method: "POST", body: form });
    setToken(data.token);
    setUser(data.user);
    reconnectSocket();
  }

  function logout() {
    setToken(null);
    setUser(null);
    reconnectSocket();
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
