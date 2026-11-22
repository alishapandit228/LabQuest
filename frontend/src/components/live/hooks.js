import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
export function useResource(path) {
  const [state, setState] = useState({}),
    [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const requestKey = `${path}:${revision}`;
  useEffect(() => {
    let live = true;
    if (path)
      api(path)
        .then((data) => {
          if (live) setState({ requestKey, data, error: "" });
        })
        .catch((error) => {
          if (live) setState({ requestKey, data: null, error: error.message });
        });
    return () => {
      live = false;
    };
  }, [path, requestKey]);
  return {
    data: state.requestKey === requestKey ? state.data : null,
    error: state.requestKey === requestKey ? state.error : "",
    loading: Boolean(path) && state.requestKey !== requestKey,
    reload,
  };
}
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  async function run(action, success = "Updated") {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const value = await action();
      setMessage(success);
      return value;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, error, run };
}
