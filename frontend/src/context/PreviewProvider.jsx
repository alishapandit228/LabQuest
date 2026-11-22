import { useEffect, useState } from "react";
import {
  api,
  authApi,
  configureSession,
  csrfToken,
  refreshSession,
  setAccessToken,
} from "../api/client";
import { PreviewContext } from "./PreviewContext";

function clearLocalDrafts() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("labquest:draft:")) localStorage.removeItem(key);
  } catch {
    /* Storage may be unavailable. */
  }
}
export default function PreviewProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    configureSession((value) => {
      if (mounted) {
        setToken(value);
        if (!value) {
          clearLocalDrafts();
          setUser(null);
        }
      }
    });
    async function restore() {
      try {
        if (csrfToken()) {
          const value = await refreshSession();
          const profile = await authApi.me(value);
          if (mounted) {
            setToken(value);
            setUser(profile);
          }
        }
      } catch {
        if (mounted) {
          clearLocalDrafts();
          setAccessToken(null);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    restore();
    return () => {
      mounted = false;
      configureSession(() => {});
    };
  }, []);
  async function login(email, password) {
    const result = await authApi.login(email, password);
    setAccessToken(result.access_token);
    const profile = await authApi.me(result.access_token);
    setToken(result.access_token);
    setUser(profile);
    return profile;
  }
  async function logout() {
    await api("/auth/logout", { method: "POST", skipRefresh: true });
    clearLocalDrafts();
    setAccessToken(null);
    setToken(null);
    setUser(null);
  }
  return (
    <PreviewContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        logout,
        role: user?.role,
        setRole: () => {},
      }}
    >
      {children}
    </PreviewContext.Provider>
  );
}
