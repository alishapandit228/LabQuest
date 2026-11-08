import { useState } from 'react'
import { validateExplanation } from './logic'

export default function WorkspaceIntegrity({ prompt, snapshots, pasteEvents }) {
  const [explanation, setExplanation] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  function validate(event) {
    event.preventDefault()
    const problem = validateExplanation(explanation)
    setError(problem)
    setNotice(problem ? '' : 'Explanation validated locally only. No submission was made or saved.')
    if (problem) event.currentTarget.elements.namedItem('explanation').focus()
  }
  return <section className="mt-6 min-w-0 space-y-5 rounded-2xl border border-white/10 bg-card p-5">
    <h2 className="text-xl font-semibold">Smart Integrity · Temporary workspace preview</h2>
    <p className="text-sm leading-6 text-slate-300">This workspace observes genuine editor paste events for size only (200 characters or 10 lines), and captures changed code about every 60 seconds. Up to 20 paste summaries and 10 code snapshots stay in memory until refresh or navigation. No clipboard history, keylogging, tab tracking, screen recording, similarity checks, or AI detection. Nothing is sent or saved.</p>
    <p className="text-sm leading-6 text-violet-200">Pasting is not proof of misconduct. Faculty review is manual; there are no automatic judgments or penalties.</p>
    <div aria-live="polite"><h3 className="font-semibold">Large-paste summaries: {pasteEvents.length}</h3>{pasteEvents.length > 0 && <p className="mt-2 text-sm text-violet-200">Informational large-paste alert · No penalty or misconduct judgment.</p>}<ul className="mt-2 space-y-2 text-xs text-slate-300">{pasteEvents.map((event, index) => <li key={index}>{event.timestamp} · {event.characters} characters · {event.lines} lines</li>)}</ul></div>
    <div><h3 className="font-semibold">Local snapshots: {snapshots.length} / 10</h3><p className="mt-2 text-xs leading-6 text-slate-400">Only changed language drafts are captured. Unchanged code creates no snapshot. Timer stops when this workspace unmounts.</p><ul className="mt-2 space-y-2 text-xs text-slate-300">{snapshots.map((snapshot, index) => <li key={index}>{snapshot.timestamp} · {snapshot.language} · {snapshot.code.length} characters</li>)}</ul></div>
    <form noValidate onSubmit={validate} className="space-y-3"><h3 className="font-semibold">Explanation preview</h3><p id="explanation-question" className="text-sm leading-6 text-violet-200">Faculty-defined sample prompt: {prompt}</p><label htmlFor="explanation" className="block text-sm font-medium">Your explanation (required for a future real submission)</label><textarea id="explanation" name="explanation" rows={4} value={explanation} onChange={(event) => { setExplanation(event.target.value); setError(''); setNotice('') }} required aria-invalid={Boolean(error)} aria-describedby={`explanation-question explanation-help${error ? ' explanation-error' : ''}`} className="w-full rounded-lg border border-slate-500 bg-background p-3 text-sm" /><p id="explanation-help" className="text-xs leading-6 text-slate-400">Temporary local input only. Submit remains disabled; this action validates explanation text only.</p>{error && <p id="explanation-error" role="alert" className="text-sm text-rose-300">{error}</p>}<button type="submit" className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold">Validate Explanation · Preview</button><p role="status" className="text-sm text-violet-200">{notice}</p></form>
  </section>
}
