import { useEffect, useRef, useState } from "react";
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
const accountChanged =
  "Your account changed in another tab. Sign in again to continue.";
export default function PreviewProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const identity = useRef(null);
  const channel = useRef(null);
  const generation = useRef(0);
  function clearSession() {
    generation.current += 1;
    identity.current = null;
    clearLocalDrafts();
    setAccessToken(null);
    setToken(null);
    setUser(null);
  }
  useEffect(() => {
    let mounted = true;
    configureSession(async (value) => {
      if (!mounted) return;
      if (!value) {
        clearSession();
        return;
      }
      const revision = generation.current;
      const profile = await authApi.me(value);
      if (!mounted || revision !== generation.current)
        throw new Error(accountChanged);
      const previous = identity.current;
      if (
        previous &&
        (previous.id !== profile.id || previous.role !== profile.role)
      ) {
        setMessage(accountChanged);
        clearSession();
        throw new Error(accountChanged);
      }
      identity.current = profile;
      setToken(value);
      setUser(profile);
    });
    // Signals contain no credentials or user data. Cookies are shared across tabs.
    if (typeof BroadcastChannel !== "undefined") {
      const connection = new BroadcastChannel("labquest-session");
      channel.current = connection;
      connection.onmessage = (event) => {
        if (event.data?.type === "account-changed") {
          setMessage(accountChanged);
          clearSession();
        }
      };
    }
    async function restore() {
      try {
        if (csrfToken()) await refreshSession();
      } catch {
        if (mounted) clearSession();
      } finally {
        if (mounted) setLoading(false);
      }
    }
    restore();
    return () => {
      mounted = false;
      channel.current?.close();
      channel.current = null;
      configureSession(() => {});
    };
  }, []);
  async function login(email, password) {
    const result = await authApi.login(email, password);
    const profile = await authApi.me(result.access_token);
    generation.current += 1;
    identity.current = profile;
    setAccessToken(result.access_token);
    setToken(result.access_token);
    setUser(profile);
    setMessage("");
    channel.current?.postMessage({ type: "account-changed" });
    return profile;
  }
  async function logout() {
    await api("/auth/logout", { method: "POST", skipRefresh: true });
    clearSession();
    channel.current?.postMessage({ type: "account-changed" });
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
      {message && (
        <p
          role="alert"
          className="border-b border-violet-400/40 bg-slate-900 p-4 text-sm text-violet-200"
        >
          {message}
        </p>
      )}
      {children}
    </PreviewContext.Provider>
  );
}
