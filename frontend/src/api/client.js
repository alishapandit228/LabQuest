// Centralized LabQuest API transport. Authentication is integrated in a later step.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001/api/v1').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiRequest(path, { token, body, ...options } = {}) {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response
  try {
    response = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
      ...options,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new ApiError(0, 'Unable to connect to LabQuest API. Check that the backend is running.')
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof data?.detail === 'string'
      ? data.detail
      : response.status === 401 ? 'Your session is invalid or has expired.'
        : response.status === 403 ? 'You do not have permission to perform this action.'
          : `Request failed (HTTP ${response.status}).`
    throw new ApiError(response.status, message)
  }
  return data
}

export const authApi = {
  login: (email, password) => apiRequest('/auth/login', { method: 'POST', body: { email, password } }),
  register: (user) => apiRequest('/auth/register', { method: 'POST', body: user }),
  me: (token) => apiRequest('/auth/me', { token }),
}

export const classroomApi = {
  list: (token) => apiRequest('/classrooms', { token }),
  get: (token, id) => apiRequest(`/classrooms/${encodeURIComponent(id)}`, { token }),
  create: (token, data) => apiRequest('/classrooms', { method: 'POST', token, body: data }),
  join: (token, joinCode) => apiRequest('/classrooms/join', { method: 'POST', token, body: { join_code: joinCode } }),
  students: (token, id) => apiRequest(`/classrooms/${encodeURIComponent(id)}/students`, { token }),
  assignments: (token, id) => apiRequest(`/classrooms/${encodeURIComponent(id)}/assignments`, { token }),
}

export const assignmentApi = {
  get: (token, id) => apiRequest(`/assignments/${encodeURIComponent(id)}`, { token }),
  create: (token, classroomId, data) => apiRequest(`/classrooms/${encodeURIComponent(classroomId)}/assignments`, { method: 'POST', token, body: data }),
  addProgram: (token, assignmentId, data) => apiRequest(`/assignments/${encodeURIComponent(assignmentId)}/programs`, { method: 'POST', token, body: data }),
  publish: (token, id) => apiRequest(`/assignments/${encodeURIComponent(id)}/publish`, { method: 'POST', token }),
}
