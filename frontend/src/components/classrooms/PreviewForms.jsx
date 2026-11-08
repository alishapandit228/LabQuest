import { useState } from 'react'
import { invitations } from './sampleData'

const inputStyle = 'mt-2 w-full rounded-lg border border-slate-500 bg-background px-3 py-3 text-sm'

export function CreateClassroomForm() {
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')
  const fields = [['name', 'Classroom name'], ['code', 'Course / subject code'], ['section', 'Academic section'], ['semester', 'Semester']]
  function validate(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const next = Object.fromEntries(fields.filter(([key]) => !String(data.get(key) || '').trim()).map(([key, label]) => [key, `Enter ${label.toLowerCase()}.`]))
    setErrors(next)
    setNotice(Object.keys(next).length ? 'Correct the highlighted fields.' : 'Preview validation complete. No classroom was created or saved.')
    if (Object.keys(next).length) form.elements.namedItem(Object.keys(next)[0])?.focus()
  }
  return (
    <section className="rounded-2xl border border-white/10 bg-card p-6">
      <h2 className="text-xl font-semibold">Create Classroom · Preview only</h2>
      <p id="create-notice" className="mt-2 text-sm leading-6 text-slate-300">Validation only. Creating classrooms is unavailable until backend integration. Changes are not saved.</p>
      <form noValidate onSubmit={validate} aria-describedby="create-notice" className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">{fields.map(([key, label]) => <div key={key}><label htmlFor={`class-${key}`} className="text-sm font-medium">{label}</label><input id={`class-${key}`} name={key} required maxLength={120} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `error-${key}` : undefined} className={inputStyle} />{errors[key] && <p id={`error-${key}`} className="mt-2 text-sm text-rose-300">{errors[key]}</p>}</div>)}</div>
        <label className="block text-sm font-medium" htmlFor="class-description">Description (optional)<textarea id="class-description" name="description" rows={3} maxLength={1000} className={inputStyle} /></label>
        <button className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold hover:bg-violet-500" type="submit">Validate classroom fields only</button>
        <p role="status" className="text-sm text-violet-200">{notice}</p>
      </form>
    </section>
  )
}

export function InviteStudents() {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  function validate(event) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('emails')
    const emails = input.value.split(/[,;\s]+/).filter(Boolean)
    const invalid = !emails.length || emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    setError(invalid ? 'Enter valid email addresses, separated by commas or new lines.' : '')
    setNotice(invalid ? '' : 'Email format checked only. College eligibility is not verified. No invitations were generated, sent, or saved.')
    if (invalid) input.focus()
  }
  return (
    <section className="rounded-2xl border border-white/10 bg-card p-6">
      <h2 className="text-xl font-semibold">Invite Students · Preview only</h2>
      <p id="invite-notice" className="mt-3 text-sm leading-6 text-slate-300">After backend integration, faculty-issued invitations will be email-bound, expiring, and delivered to college email through Gmail SMTP. Sending is unavailable; no tokens or links are generated.</p>
      <form noValidate onSubmit={validate} aria-describedby="invite-notice" className="mt-5 space-y-4">
        <label htmlFor="invite-emails" className="block text-sm font-medium">College email addresses<textarea id="invite-emails" name="emails" required rows={3} spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={`email-help${error ? ' email-error' : ''}`} className={inputStyle} /></label>
        <p id="email-help" className="text-xs text-slate-400">Separate addresses with commas or new lines. Use sample addresses in this preview.</p>
        {error && <p id="email-error" className="text-sm text-rose-300">{error}</p>}
        <button type="submit" className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold hover:bg-violet-500">Validate email format only</button>
        <p role="status" className="text-sm text-violet-200">{notice}</p>
      </form>
      <h3 className="mt-6 font-medium">Example invitation statuses · Sample data only</h3>
      <ul className="mt-3 divide-y divide-white/10">{invitations.map((invite) => <li key={invite.email} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="break-all text-slate-300">{invite.email}</span><span className={invite.status === 'Accepted' ? 'text-emerald-300' : 'text-violet-300'}>{invite.status}</span></li>)}</ul>
    </section>
  )
}
