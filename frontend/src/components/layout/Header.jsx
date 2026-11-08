import { useLocation } from 'react-router-dom'

export default function Header() {
  const { pathname } = useLocation()
  const title = pathname.startsWith('/integrity') ? 'Smart Integrity' : pathname === '/progress' ? 'Progress' : pathname === '/attendance' ? 'Attendance' : pathname.startsWith('/workspace/') ? 'Coding Workspace' : pathname.startsWith('/classrooms') ? 'Classrooms' : pathname.startsWith('/weekly-programs') ? 'Weekly Programs' : 'Dashboard'
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5 sm:px-10">
      <div>
        <p className="text-xs text-slate-400">Workspace / Preview</p>
        <p className="mt-1 font-semibold">{title}</p>
      </div>
      <div className="flex items-center gap-3" aria-label="User profile placeholder">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-full border border-primary/40 bg-primary/15 text-sm font-semibold text-violet-200">LQ</span>
        <div><p className="text-sm font-medium">Your profile</p><p className="text-xs text-slate-400">UI preview</p></div>
      </div>
    </header>
  )
}
