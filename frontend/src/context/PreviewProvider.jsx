import { useState } from 'react'
import { authApi } from '../api/client'
import { PreviewContext } from './PreviewContext'

// Keep the access token in memory only; refreshing the page requires login again.
// This avoids exposing a bearer token through localStorage.
export default function PreviewProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [previewRole, setPreviewRole] = useState('student')

  async function login(email, password) {
    const result = await authApi.login(email, password)
    const profile = await authApi.me(result.access_token)
    setUser(profile)
    setToken(result.access_token)
    return profile
  }

  function logout() {
    setUser(null)
    setToken(null)
  }

  // Legacy preview pages use this hook; their role switch never grants API permissions.
  const role = user?.role ?? previewRole
  const setRole = user ? () => {} : setPreviewRole
  return (
    <PreviewContext.Provider value={{ user, token, login, logout, role, setRole }}>
      {children}
    </PreviewContext.Provider>
  )
}
