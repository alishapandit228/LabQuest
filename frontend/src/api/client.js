const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(
  /\/$/,
  "",
);
let accessToken = null;
let onSession = () => {};
let refreshing = null;
export function configureSession(callback) {
  onSession = callback;
}
export function setAccessToken(token) {
  accessToken = token;
}
export function csrfToken() {
  return (
    document.cookie
      .split("; ")
      .find((item) => item.startsWith("labquest_csrf="))
      ?.split("=")
      .slice(1)
      .join("=") || ""
  );
}
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
export async function refreshSession() {
  if (!refreshing) {
    const renew = async () => {
      const result = await apiRequest("/auth/refresh", {
        method: "POST",
        skipRefresh: true,
      });
      // Validate/update the account before retrying any original request.
      await onSession(result.access_token);
      accessToken = result.access_token;
      return accessToken;
    };
    // Serialize rotating-cookie refreshes across same-origin tabs as well.
    refreshing = (
      typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks.request("labquest-refresh", renew)
        : renew()
    )
      .catch(async (error) => {
        accessToken = null;
        await onSession(null);
        throw error;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}
export async function apiRequest(
  path,
  { token, body, skipRefresh = false, ...options } = {},
) {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const bearer = token || accessToken;
  if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
  if (["POST", "PUT", "PATCH", "DELETE"].includes(options.method))
    headers.set("X-CSRF-Token", csrfToken());
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: "include",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      0,
      "Unable to connect to LabQuest. Check your connection and try again.",
    );
  }
  if (response.status === 401 && !skipRefresh && !path.startsWith("/auth/")) {
    const renewed = await refreshSession();
    return apiRequest(path, {
      ...options,
      token: renewed,
      body,
      skipRefresh: true,
    });
  }
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail
              .map((e) =>
                typeof e === "string"
                  ? e
                  : `${e.loc?.slice(1).join(".") || "Request"}: ${e.msg}`,
              )
              .join("; ")
          : `Request failed (${response.status})`;
    throw new ApiError(response.status, detail);
  }
  return data;
}
export const api = (path, options) => apiRequest(path, options);
export const authApi = {
  login: (email, password) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: { email, password },
      skipRefresh: true,
    }),
  register: (body) =>
    apiRequest("/auth/register", { method: "POST", body, skipRefresh: true }),
  me: (token) => apiRequest("/auth/me", { token }),
};
export const classroomApi = {
  list: () => api("/classrooms"),
  get: (_, id) => api(`/classrooms/${id}`),
  create: (_, body) => api("/classrooms", { method: "POST", body }),
  join: (_, join_code) =>
    api("/classrooms/join", { method: "POST", body: { join_code } }),
  students: (_, id) => api(`/classrooms/${id}/students`),
  assignments: (_, id) => api(`/classrooms/${id}/assignments`),
};
export const assignmentApi = {
  get: (_, id) => api(`/assignments/${id}`),
  create: (_, id, body) =>
    api(`/classrooms/${id}/assignments`, { method: "POST", body }),
  addProgram: (_, id, body) =>
    api(`/assignments/${id}/programs`, { method: "POST", body }),
  publish: (_, id) => api(`/assignments/${id}/publish`, { method: "POST" }),
};
