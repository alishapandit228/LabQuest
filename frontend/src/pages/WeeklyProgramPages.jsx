import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { usePreviewRole } from '../context/PreviewContext'
import { classrooms } from '../components/classrooms/sampleData'
import { languages, programs } from '../components/programs/sampleData'
import ProgramForm from '../components/programs/ProgramForm'

export function WeekAccordion({ week, items }) {
  return <details className="rounded-2xl border border-white/10 bg-card p-5"><summary className="cursor-pointer rounded-lg leading-7"><span className="font-semibold">Week {week} · {items[0].weekTitle}</span><span className="ml-3 text-sm text-slate-300">{items.length} programs · Sample preview</span></summary><div className="mt-5 grid gap-4 sm:grid-cols-2">{items.map((program) => <Link key={program.id} to={`/weekly-programs/${program.id}`} className="rounded-xl border border-slate-500 p-5 hover:border-primary"><span className={`text-xs ${program.status === 'Completed' ? 'text-emerald-300' : 'text-violet-300'}`}>{program.status} · Sample status</span><h3 className="mt-3 text-lg font-semibold">{program.title}</h3><p className="mt-2 text-sm text-slate-300">{languages.join(' · ')}</p><span className="mt-4 block text-sm text-violet-300">View problem →</span></Link>)}</div></details>
}

function PreviewNotice() {
  return <p className="my-6 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-violet-200">Local sample data · UI preview only. Statuses and marks are demonstration data, not real submissions or grades. No execution, publishing, or grading is available.</p>
}

export function WeeklyProgramsPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('classroom') || ''
  const classroom = classrooms.find((room) => room.id === selected)
  const { role, setRole } = usePreviewRole()
  const [createOpen, setCreateOpen] = useState(false)
  const items = programs.filter((program) => program.classroomId === classroom?.id)
  const weeks = [...new Set(items.map((program) => program.week))].sort((a, b) => a - b)
  return <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-6 py-8 sm:px-10">
    <h1 className="text-3xl font-bold">Weekly Programs</h1><PreviewNotice />
    <div className="mb-5 grid gap-5 sm:grid-cols-2"><div><label htmlFor="weekly-classroom" className="text-sm font-medium">Sample classroom</label><select id="weekly-classroom" value={classroom ? selected : ''} onChange={(event) => { setParams(event.target.value ? { classroom: event.target.value } : {}); setCreateOpen(false) }} className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3"><option value="">Select a classroom</option>{classrooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.code}</option>)}</select></div><div><label htmlFor="weekly-role" className="text-sm font-medium">Preview only · View as</label><select id="weekly-role" value={role} onChange={(event) => { setRole(event.target.value); setCreateOpen(false) }} aria-describedby="weekly-role-help" className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3"><option value="student">Student</option><option value="faculty">Faculty</option></select></div></div>
    <p id="weekly-role-help" className="mb-6 text-sm text-slate-400">Changes the UI preview only, not identity or permissions. Preview role is not saved.</p>
    {role === 'faculty' && <button type="button" onClick={() => setCreateOpen(!createOpen)} aria-expanded={createOpen} aria-controls="weekly-create" className="mb-6 rounded-lg bg-primary px-4 py-3 text-sm font-semibold">{createOpen ? 'Close create form' : 'Create Weekly Program · Preview'}</button>}
    <div id="weekly-create">{role === 'faculty' && createOpen && <ProgramForm classroomId={classroom?.id} onClose={() => setCreateOpen(false)} />}</div>
    <section aria-label="Weekly assignments" className="mt-6 space-y-5">{!classroom ? <EmptyState title="Select a classroom" description="Choose a sample classroom to explore its weekly assignments." /> : !items.length ? <EmptyState title="No weekly programs yet" description="This sample classroom has no assigned programs. Faculty will manually create weekly lab programs after backend integration." /> : weeks.map((week) => <WeekAccordion key={week} week={week} items={items.filter((program) => program.week === week)} />)}</section>
  </main>
}

function EmptyState({ title, description }) {
  return <div className="rounded-2xl border border-dashed border-slate-500 bg-card p-8"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 text-sm leading-6 text-slate-300">{description}</p></div>
}

export function ProgramDetailPage() {
  const { programId } = useParams()
  const program = programs.find((item) => item.id === programId)
  const classroom = classrooms.find((room) => room.id === program?.classroomId)
  return <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-6 py-8 sm:px-10">
    <Link to={classroom ? `/weekly-programs?classroom=${classroom.id}` : '/weekly-programs'} className="text-sm text-violet-300 underline underline-offset-4">← Back to Weekly Programs</Link>
    {!program ? <div className="mt-6"><h1 className="text-3xl font-bold">Program not found</h1><p className="mt-3 text-slate-300">This program is not part of the local sample data.</p></div> : <>
      <h1 className="mt-6 text-3xl font-bold">{program.title}</h1><p className="mt-3 text-sm leading-6 text-slate-300">Week {program.week} · {classroom.name} · {classroom.code} · {program.status}</p><PreviewNotice />
      <div className="space-y-5">{[['Problem statement', program.statement], ['Input format', program.input], ['Output format', program.output], ['Constraints', program.constraints], ['Supported languages', languages.join(' · ')], ['Total marks (sample)', program.marks]].map(([title, content]) => <section key={title} className="rounded-xl border border-white/10 bg-card p-5"><h2 className="font-semibold">{title}</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">{content}</p></section>)}
      <section className="rounded-xl border border-white/10 bg-card p-5"><h2 className="font-semibold">Public sample test cases · Sample input / output</h2><div className="mt-4 space-y-5">{program.tests.map((test, index) => <div key={index}><h3 className="text-sm font-medium">Public case {index + 1} · {test.weight} sample marks</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{[['Sample input', test.input], ['Expected sample output', test.output]].map(([label, value]) => <div key={label}><p className="text-xs text-slate-400">{label}</p><pre className="mt-2 overflow-x-auto rounded-lg bg-sidebar p-4 text-sm whitespace-pre-wrap break-all">{value}</pre></div>)}</div></div>)}</div><p className="mt-5 text-sm leading-6 text-slate-300">Hidden test cases are not visible to students. No hidden inputs, outputs, or answers are included in this preview.</p></section>
      <section className="rounded-xl border border-dashed border-slate-500 p-6"><h2 className="font-semibold">Coding workspace · Preview</h2><p className="mt-3 text-sm leading-6 text-slate-400">Explore the editor with unsaved drafts. Code execution, submissions, and grading remain unavailable.</p><Link to={`/workspace/${program.id}`} className="mt-4 inline-block rounded-lg bg-primary px-4 py-3 text-sm font-semibold">Open Coding Workspace</Link></section></div>
    </>}
  </main>
}
