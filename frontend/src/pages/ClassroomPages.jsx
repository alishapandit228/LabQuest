import { createContext, useContext, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { classrooms } from '../components/classrooms/sampleData'
import { CreateClassroomForm, InviteStudents } from '../components/classrooms/PreviewForms'

const PreviewContext = createContext(null)
export function ClassroomPreviewProvider({ children }) {
  const [role, setRole] = useState('student')
  return <PreviewContext.Provider value={{ role, setRole }}>{children}</PreviewContext.Provider>
}

function PreviewNotice() {
  return <p className="my-6 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-violet-200">Local sample data · UI preview only. No live enrollment or permissions. Students will join through faculty-issued, expiring, email-bound invitations after backend integration.</p>
}

export function ClassroomsPage() {
  const { role, setRole } = useContext(PreviewContext)
  const [empty, setEmpty] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-6 py-8 sm:px-10">
      <h1 className="text-3xl font-bold">Classrooms</h1>
      <PreviewNotice />
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <label htmlFor="preview-role" className="text-sm font-medium">Preview only · View as <select id="preview-role" value={role} onChange={(event) => setRole(event.target.value)} aria-describedby="role-help" className="ml-2 rounded-lg border border-slate-500 bg-card p-2"><option value="student">Student</option><option value="faculty">Faculty</option></select></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={empty} onChange={(event) => setEmpty(event.target.checked)} className="size-4 accent-primary" />Preview empty classrooms</label>
      </div>
      <p id="role-help" className="mb-6 text-sm text-slate-400">This switch changes the UI preview only, not your identity or permissions. Preview choices are not saved.</p>
      <h2 className="mb-4 text-xl font-semibold">{role === 'student' ? 'Enrolled classrooms' : 'Your classrooms'} · Sample data</h2>
      {empty ? <section className="rounded-2xl border border-dashed border-slate-500 bg-card p-8 text-center"><h3 className="text-lg font-semibold">No classrooms yet</h3><p className="mt-3 text-sm leading-6 text-slate-300">{role === 'student' ? 'Your enrolled classrooms will appear here. Faculty will invite you through email-bound invitations to your college email after backend integration.' : 'Your classrooms will appear here once classroom creation is available.'}</p></section> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{classrooms.map((room) => <Link key={room.id} to={`/classrooms/${room.id}`} className="rounded-2xl border border-white/10 bg-card p-6 hover:border-primary"><span className="text-xs text-violet-300">{room.status} · Sample</span><h3 className="mt-3 text-xl font-semibold">{room.name}</h3><p className="mt-2 text-sm text-slate-300">{room.code} · {room.section}</p><p className="mt-4 text-sm text-slate-300">{room.faculty}</p><p className="mt-2 text-sm text-slate-400">{room.members.length} sample students · Semester {room.semester}</p><span className="mt-5 block text-sm text-violet-300">View classroom →</span></Link>)}</div>}
      {role === 'faculty' && <div className="mt-8 space-y-6"><button type="button" onClick={() => setCreateOpen(!createOpen)} aria-expanded={createOpen} aria-controls="create-classroom" className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold">{createOpen ? 'Close create form' : 'Create Classroom · Preview'}</button><div id="create-classroom">{createOpen && <CreateClassroomForm />}</div><InviteStudents /></div>}
    </main>
  )
}

export function ClassroomDetailPage() {
  const { classroomId } = useParams()
  const { role } = useContext(PreviewContext)
  const room = classrooms.find((item) => item.id === classroomId)
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-6 py-8 sm:px-10">
      <Link to="/classrooms" className="text-sm text-violet-300 underline underline-offset-4">← Back to Classrooms</Link>
      {!room ? <section className="mt-8 rounded-2xl bg-card p-8"><h1 className="text-3xl font-bold">Classroom not found</h1><p className="mt-3 text-slate-300">This classroom is not part of the local sample data. Return to Classrooms to explore a preview.</p></section> : <>
        <h1 className="mt-6 text-3xl font-bold">{room.name}</h1><PreviewNotice />
        <section className="rounded-2xl border border-white/10 bg-card p-6"><h2 className="text-xl font-semibold">Overview</h2><p className="mt-3 leading-7 text-slate-300">{room.description}</p><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">{[['Course code', room.code], ['Faculty', room.faculty], ['Section', room.section], ['Semester', room.semester], ['Status', room.status], ['Enrollment', `${room.members.length} sample students`]].map(([label, value]) => <div key={label}><dt className="text-slate-400">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}</dl></section>
        <section className="mt-6 rounded-2xl border border-white/10 bg-card p-6"><h2 className="text-xl font-semibold">Students / members · Sample only</h2><ul className="mt-4 divide-y divide-white/10">{room.members.map((name) => <li key={name} className="py-3 text-sm text-slate-300">{name}</li>)}</ul></section>
        <section className="my-6 rounded-2xl border border-dashed border-slate-500 p-6"><h2 className="text-xl font-semibold">Weekly lab programs</h2><p className="mt-3 text-sm text-slate-400">Placeholder only. Weekly lab programs are not implemented yet.</p></section>
        {role === 'faculty' && <InviteStudents />}
      </>}
    </main>
  )
}
