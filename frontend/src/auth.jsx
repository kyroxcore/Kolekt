import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!localStorage.getItem("kolekt_token")) {
      setUser(null);
      setReady(true);
      return;
    }
    try {
      setUser(await api("/me"));
    } catch {
      setUser(null);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
    const onLogout = () => setUser(null);
    window.addEventListener("kolekt:logout", onLogout);
    return () => window.removeEventListener("kolekt:logout", onLogout);
  }, [refresh]);

  const signIn = (data) => {
    localStorage.setItem("kolekt_token", data.token);
    setUser(data.user);
  };
  const signOut = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* déjà déconnecté */
    }
    localStorage.removeItem("kolekt_token");
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, setUser, ready, signIn, signOut, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
