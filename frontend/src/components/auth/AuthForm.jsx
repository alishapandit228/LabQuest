import { useState } from 'react'
import { Link } from 'react-router-dom'
import FormField from './FormField'

const passwordHint = 'Use at least 8 characters, including uppercase, lowercase, a number, and a symbol. These are preview validation rules.'

export default function AuthForm({ mode }) {
  const register = mode === 'register'
  const reset = mode === 'reset'
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')

  function validatePreview(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const next = {}
    const email = String(values.get('email') || '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid college email address.'
    if (register && !String(values.get('fullName') || '').trim()) next.fullName = 'Enter your full name.'
    const password = String(values.get('password') || '')
    if (!reset && !password) next.password = 'Enter your password.'
    if (register && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) next.password = 'Use 8 or more characters with uppercase, lowercase, a number, and a symbol.'
    if (register && values.get('confirmPassword') !== password) next.confirmPassword = 'Passwords must match.'
    if (register && !['student', 'faculty'].includes(values.get('role'))) next.role = 'Select student or faculty.'
    setErrors(next)
    setNotice(Object.keys(next).length ? 'Please correct the highlighted fields. Submission remains unavailable.' : 'Preview validation complete. Submission is unavailable until backend integration; no request was sent.')
    if (Object.keys(next).length) form.elements.namedItem(Object.keys(next)[0])?.focus()
  }

  return (
    <form noValidate onSubmit={validatePreview} aria-describedby="backend-notice" className="space-y-5">
      {register && <FormField id="fullName" label="Full name" autoComplete="name" maxLength={120} error={errors.fullName} />}
      <FormField id="email" label="College email" type="email" autoComplete="email" spellCheck={false} error={errors.email} hint="Use your college-issued email. College eligibility and email ownership will be verified after backend integration." />
      {!reset && <FormField id="password" label="Password" type="password" autoComplete={register ? 'new-password' : 'current-password'} error={errors.password} hint={register ? passwordHint : undefined} />}
      {register && <>
        <FormField id="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" error={errors.confirmPassword} />
        <fieldset aria-describedby={`role-hint${errors.role ? ' role-error' : ''}`}>
          <legend className="mb-3 text-sm font-medium">Your role</legend>
          <div className="grid grid-cols-2 gap-3">{['student', 'faculty'].map((role) => <label key={role} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-500 bg-card p-3 text-sm capitalize"><input type="radio" name="role" value={role} defaultChecked={role === 'student'} required className="size-4 accent-primary" />{role}</label>)}</div>
          <p id="role-hint" className="mt-3 text-xs leading-5 text-slate-400">College email verification is required for all accounts. Faculty accounts also require approval. Neither is available in this preview.</p>
          {errors.role && <p id="role-error" className="mt-2 text-sm text-rose-300">{errors.role}</p>}
        </fieldset>
      </>}
      {!register && !reset && <Link to="/forgot-password" className="block text-right text-sm text-violet-300 underline underline-offset-4">Forgot password?</Link>}
      {reset && <p className="rounded-lg border border-white/10 bg-card p-4 text-sm leading-6 text-slate-300">Reset-request placeholder only. No reset link will be generated or emailed.</p>}
      <button type="submit" className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-violet-500">Check {reset ? 'reset-request' : register ? 'registration' : 'login'} fields (preview only)</button>
      <p className="text-center text-xs text-slate-400">Validation only · {reset ? 'Password reset' : register ? 'Registration' : 'Login'} unavailable</p>
      <p role="status" aria-live="polite" className="text-sm leading-6 text-violet-200">{notice}</p>
      <p className="text-center text-sm text-slate-400">{register || reset ? <Link to="/login" className="text-violet-300 underline underline-offset-4">Back to login</Link> : <>New to LabQuest? <Link to="/register" className="text-violet-300 underline underline-offset-4">Register</Link></>}</p>
    </form>
  )
}
