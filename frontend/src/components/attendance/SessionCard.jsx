import { useState } from 'react'
import { DEMO_CODE, codingUnlocked, sampleRoster, validateCode } from './state'

export default function SessionCard({ classroom, role, session, dispatch }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const roster = sampleRoster(classroom, session)
  const present = roster.filter((member) => member.status === 'Present').length
  const unlocked = codingUnlocked(session)
  function confirm(event) {
    event.preventDefault()
    const problem = validateCode(code, session)
    setError(problem)
    if (problem) event.currentTarget.elements.namedItem('attendance-code').focus()
    else dispatch({ type: 'confirm', classroomId: classroom.id, code })
  }
  function transition(type) {
    dispatch({ type, classroomId: classroom.id })
    setCode('')
    setError('')
  }
  return <>
    <section className="rounded-2xl border border-white/10 bg-card p-5 sm:p-6">
      <h2 className="text-xl font-semibold">Demo attendance session</h2>
      <p className="mt-3 text-sm text-slate-300">{classroom.name} · {classroom.code}</p>
      <p role="status" className="mt-3 text-sm text-violet-200">Session status: {session.status} · Preview only</p>
      <p className="mt-3 text-sm text-slate-300">Sample attendance: {present} present / {roster.length} students</p>
      <div className="my-5 rounded-xl border border-primary/30 bg-primary/10 p-4"><p className="text-sm font-semibold text-violet-200">DEMO attendance code: <span className="break-all font-mono">{DEMO_CODE}</span></p><p id="demo-code-help" className="mt-2 text-xs leading-6 text-slate-300">Public, fixed interface-testing code only. Not secure or suitable for real attendance. No real attendance is recorded.</p></div>
      {role === 'faculty' ? <><div className="flex flex-wrap gap-3"><button type="button" onClick={() => transition('start')} disabled={session.status === 'Active'} className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">Start Session · Preview</button><button type="button" onClick={() => transition('end')} disabled={session.status !== 'Active'} className="rounded-lg border border-slate-500 px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50">End Session · Preview</button></div><p className="mt-3 text-xs leading-6 text-slate-400">Starting a new demo session resets its preview confirmation. Ending a session locks the coding-access indicator. Nothing is saved.</p></> : <form noValidate onSubmit={confirm} aria-describedby="demo-code-help" className="space-y-4"><label htmlFor="attendance-code" className="block text-sm font-medium">Demo attendance code</label><input id="attendance-code" name="attendance-code" value={code} onChange={(event) => { setCode(event.target.value); setError('') }} required autoComplete="off" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={error ? 'attendance-code-error' : 'demo-code-help'} className="w-full rounded-lg border border-slate-500 bg-background px-3 py-3 text-sm sm:max-w-sm" />{error && <p id="attendance-code-error" role="alert" className="text-sm text-rose-300">{error}</p>}<button type="submit" className="block rounded-lg bg-primary px-4 py-3 text-sm font-semibold">Check demo code · Preview only</button><p className="text-xs leading-6 text-slate-400">{session.status === 'Active' ? 'Enter the displayed code to explore a local preview confirmation.' : 'No active demo session. Switch to Faculty preview and start a session to test code entry.'}</p></form>}
      <p role="status" className="mt-5 text-sm text-emerald-300">{session.confirmed ? 'Preview-only attendance confirmation: demo code matched. No real attendance was recorded.' : ''}</p>
    </section>
    <section className="mt-6 rounded-2xl border border-white/10 bg-card p-5"><h2 className="text-lg font-semibold">Coding access · Demo indicator</h2><p role="status" className={`mt-3 font-medium ${unlocked ? 'text-emerald-300' : 'text-slate-300'}`}>{unlocked ? 'Unlocked' : 'Locked'} · Preview only</p><p className="mt-3 text-sm leading-6 text-slate-400">Real coding access will depend on verified attendance and backend authorization. This client-side state is not a security control. Workspace routes remain accessible as previews.</p></section>
    {role === 'faculty' && <section className="mt-6 rounded-2xl border border-white/10 bg-card p-5"><h2 className="text-xl font-semibold">Sample attendance roster</h2><p className="mt-2 text-sm text-slate-400">Demonstration members and statuses only. The first member represents the student in this preview.</p><ul className="mt-4 divide-y divide-white/10">{roster.map((member) => <li key={member.name} className="flex flex-wrap justify-between gap-3 py-4 text-sm"><span className="text-slate-300">{member.name}</span><span className={member.status === 'Present' ? 'text-emerald-300' : 'text-slate-400'}>{member.status}</span></li>)}</ul></section>}
  </>
}
