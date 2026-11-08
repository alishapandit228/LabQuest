import { useState } from 'react'

export default function FormField({ id, label, type = 'text', error, hint, ...props }) {
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  const descriptions = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-slate-200">{label}</label>
      <div className="relative">
        <input {...props} id={id} name={id} type={password && visible ? 'text' : type} required aria-invalid={Boolean(error)} aria-describedby={descriptions || undefined} className={`w-full rounded-lg border bg-card px-3 py-3 text-sm text-slate-100 ${password ? 'pr-20' : ''} ${error ? 'border-rose-400' : 'border-slate-500'}`} />
        {password && <button type="button" aria-controls={id} aria-pressed={visible} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} onClick={() => setVisible(!visible)} className="absolute inset-y-0 right-0 rounded-r-lg px-3 text-sm text-violet-300">{visible ? 'Hide' : 'Show'}</button>}
      </div>
      {hint && <p id={`${id}-hint`} className="mt-2 text-xs leading-5 text-slate-400">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-2 text-sm text-rose-300">{error}</p>}
    </div>
  )
}
