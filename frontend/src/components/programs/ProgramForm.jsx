import { useRef, useState } from 'react'
import { classrooms } from '../classrooms/sampleData'
import { languages } from './sampleData'
import { removeCase, validateProgram } from './validation'

const control = 'mt-2 w-full rounded-lg border border-slate-500 bg-background px-3 py-3 text-sm'
const fields = [['week', 'Week number', 'number'], ['title', 'Program title'], ['statement', 'Problem statement', 'textarea'], ['input', 'Input format', 'textarea'], ['output', 'Output format', 'textarea'], ['constraints', 'Constraints', 'textarea'], ['explanationPrompt', 'Faculty explanation prompt', 'textarea'], ['instructions', 'Explanation / instructions (optional)', 'textarea'], ['marks', 'Total marks', 'number']]

export default function ProgramForm({ classroomId, onClose }) {
  const nextId = useRef(2)
  const [cases, setCases] = useState([{ id: 1, visibility: 'public', input: '', output: '', weight: '' }])
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')
  function update(id, key, value) {
    setCases((rows) => rows.map((row) => row.id === id ? { ...row, [key]: value } : row))
    setNotice('')
    setErrors({})
  }
  function validate(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const result = validateProgram(Object.fromEntries(data), data.getAll('languages'), cases)
    setErrors(result)
    setNotice(Object.keys(result).length ? 'Correct the errors below. Nothing was saved.' : `Unsaved preview: ${data.get('title')} · ${cases.length} test cases · ${data.get('marks')} marks. Validation only; nothing was created or published.`)
    if (Object.keys(result).length) requestAnimationFrame(() => form.querySelector('[aria-invalid="true"]')?.focus())
  }
  function error(key) { return errors[key] && <p id={`error-${key}`} className="mt-2 text-sm text-rose-300">{errors[key]}</p> }
  function accessibility(key) { return { 'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? `error-${key}` : undefined } }
  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-card p-6">
      <div className="flex flex-wrap justify-between gap-3"><h2 className="text-xl font-semibold">Create Weekly Program · Preview only</h2><button type="button" onClick={onClose} className="rounded-lg border border-slate-500 px-4 py-2 text-sm">Close form</button></div>
      <p id="program-form-notice" className="my-4 text-sm leading-6 text-slate-300">Validation only. No creation or publishing is available. Hidden values stay local to this form and are discarded when closed, reset, or left. Use sample values only.</p>
      <form noValidate onSubmit={validate} onChange={() => setNotice('')} onReset={() => { setCases([{ id: nextId.current++, visibility: 'public', input: '', output: '', weight: '' }]); setErrors({}); setNotice('Form reset. Nothing was saved.') }} aria-describedby="program-form-notice" className="space-y-5">
        <div><label htmlFor="program-classroom" className="text-sm font-medium">Sample classroom</label><select id="program-classroom" name="classroom" defaultValue={classroomId || ''} required {...accessibility('classroom')} className={control}><option value="">Select classroom</option>{classrooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.code}</option>)}</select>{error('classroom')}</div>
        {fields.map(([key, label, type]) => <div key={key}><label htmlFor={`program-${key}`} className="text-sm font-medium">{label}</label>{type === 'textarea' ? <textarea id={`program-${key}`} name={key} rows={3} required={key !== 'instructions'} {...accessibility(key)} className={control} /> : <input id={`program-${key}`} name={key} type={type || 'text'} min={type === 'number' ? (key === 'week' ? 1 : 0.01) : undefined} step={key === 'week' ? 1 : 'any'} required {...accessibility(key)} className={control} />}{error(key)}</div>)}
        <fieldset><legend className="text-sm font-medium">Supported languages (select at least one)</legend><div className="mt-3 flex flex-wrap gap-5">{languages.map((language) => <label key={language} className="flex items-center gap-2 text-sm"><input type="checkbox" name="languages" value={language} {...accessibility('languages')} className="size-4 accent-primary" />{language}</label>)}</div>{error('languages')}</fieldset>
        <fieldset><legend className="text-lg font-semibold">Public and hidden test cases</legend><p className="mt-2 text-sm text-slate-400">Empty input is allowed for programs requiring no input. Expected output and a positive weight are required. Weights must total the program marks.</p>{error('cases')}
          <div className="mt-4 space-y-4">{cases.map((row, index) => <fieldset key={row.id} className="min-w-0 rounded-xl border border-slate-500 p-4"><legend className="px-2 text-sm">Test case {index + 1}</legend><label className="block text-sm" htmlFor={`visibility-${row.id}`}>Visibility<select id={`visibility-${row.id}`} value={row.visibility} onChange={(event) => update(row.id, 'visibility', event.target.value)} className={control}><option value="public">Public</option><option value="hidden">Hidden · Local form only</option></select></label><div className="mt-4 grid gap-4 sm:grid-cols-2">{['input', 'output'].map((key) => <div key={key}><label htmlFor={`case-${row.id}-${key}`} className="text-sm">{key === 'input' ? 'Input (may be empty)' : 'Expected output'}</label><textarea id={`case-${row.id}-${key}`} rows={3} value={row[key]} onChange={(event) => update(row.id, key, event.target.value)} {...accessibility(`case-${row.id}-${key}`)} className={control} />{error(`case-${row.id}-${key}`)}</div>)}</div><label className="mt-4 block text-sm" htmlFor={`case-${row.id}-weight`}>Mark weight<input id={`case-${row.id}-weight`} type="number" min="0.01" step="any" value={row.weight} onChange={(event) => update(row.id, 'weight', event.target.value)} {...accessibility(`case-${row.id}-weight`)} className={control} /></label>{error(`case-${row.id}-weight`)}<button type="button" onClick={() => { setCases((rows) => removeCase(rows, row.id)); setErrors({}); setNotice('Test case removed. Changes are unsaved.') }} className="mt-4 rounded-lg border border-slate-500 px-3 py-2 text-sm" aria-label={`Remove test case ${index + 1}`}>Remove test case</button></fieldset>)}</div>
          <button type="button" onClick={() => { setCases((rows) => [...rows, { id: nextId.current++, visibility: 'public', input: '', output: '', weight: '' }]); setNotice('Test case added. Changes are unsaved.'); setErrors({}) }} className="mt-4 rounded-lg border border-violet-400 px-4 py-2 text-sm text-violet-200">Add test case</button>
        </fieldset>
        <div className="flex flex-wrap gap-3"><button type="submit" className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold">Validate unsaved preview only</button><button type="reset" className="rounded-lg border border-slate-500 px-4 py-3 text-sm">Reset form</button></div>
        <p role="status" className="text-sm leading-6 text-violet-200">{notice}</p>
      </form>
    </section>
  )
}
