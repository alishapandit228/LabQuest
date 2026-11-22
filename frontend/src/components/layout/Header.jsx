import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { usePreviewRole } from '../../context/PreviewContext'

export default function Header() {
  const [error,setError]=useState('')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, logout } = usePreviewRole()
  const title = pathname.startsWith('/integrity') ? 'Smart Integrity' : pathname === '/progress' ? 'Progress' : pathname === '/attendance' ? 'Attendance' : pathname.startsWith('/workspace/') ? 'Coding Workspace' : pathname.startsWith('/classrooms') ? 'Classrooms' : pathname.startsWith('/weekly-programs') ? 'Weekly Programs' : 'Dashboard'
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5 sm:px-10">
      <div>
        <p className="text-xs text-slate-400">Workspace</p>
        <p className="mt-1 font-semibold">{title}</p>
      </div>
      <div className="flex items-center gap-3" aria-label="Signed in user">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-full border border-primary/40 bg-primary/15 text-sm font-semibold text-violet-200">LQ</span>
        <div><p className="text-sm font-medium">{user?.full_name || "Your profile"}</p><p className="text-xs text-slate-400">{user?.role || ""}</p></div>
        {error&&<p role="alert" className="text-xs text-rose-300">{error}</p>}
        <button type="button" onClick={async () => { try { await logout(); navigate("/login", { replace: true }) } catch(e) { setError(e.message) } }} className="rounded-lg border border-white/20 px-3 py-2 text-sm hover:bg-white/10">Sign out</button>
      </div>
    </header>
  )
}
