import { useReducer, useState } from 'react'
import { usePreviewRole } from '../context/PreviewContext'
import { classrooms } from '../components/classrooms/sampleData'
import { attendanceReducer, initialSession } from '../components/attendance/state'
import SessionCard from '../components/attendance/SessionCard'
import AttendanceHistory from '../components/attendance/AttendanceHistory'

export default function AttendancePage() {
  const { role, setRole } = usePreviewRole()
  const [classroomId, setClassroomId] = useState('')
  const [sessions, dispatch] = useReducer(attendanceReducer, {})
  const classroom = classrooms.find((room) => room.id === classroomId)
  const session = sessions[classroomId] || initialSession
  return <main id="main-content" tabIndex={-1} className="mx-auto min-w-0 max-w-6xl px-6 py-8 sm:px-10">
    <h1 className="text-3xl font-bold">Attendance</h1>
    <p className="my-6 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-violet-200">Attendance UI preview only · All names, counts, codes, and history are demonstration data. Session changes live only in memory and disappear on refresh or when leaving this page. No real attendance or permissions are changed.</p>
    <div className="mb-5 grid gap-5 sm:grid-cols-2"><div><label htmlFor="attendance-classroom" className="text-sm font-medium">Sample classroom</label><select id="attendance-classroom" value={classroomId} onChange={(event) => setClassroomId(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3"><option value="">Select a classroom</option>{classrooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.code}</option>)}</select></div><div><label htmlFor="attendance-role" className="text-sm font-medium">Preview only · View as</label><select id="attendance-role" value={role} onChange={(event) => setRole(event.target.value)} aria-describedby="attendance-role-help" className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3"><option value="student">Student</option><option value="faculty">Faculty</option></select></div></div>
    <p id="attendance-role-help" className="mb-6 text-sm text-slate-400">Changes the UI preview only, not identity or authorization. Select a classroom, start a Faculty demo session, then use Student preview to test the code.</p>
    {!classroom ? <section className="rounded-2xl border border-dashed border-slate-500 bg-card p-8"><h2 className="text-xl font-semibold">Select a classroom</h2><p className="mt-3 text-sm text-slate-300">Choose a sample classroom to explore attendance sessions and history.</p></section> : <>
      {session.status === 'Not started' && <p className="mb-5 rounded-lg border border-dashed border-slate-500 p-4 text-sm text-slate-300">No demo session started for this classroom. Faculty preview can start one locally.</p>}
      <SessionCard key={`${classroomId}-${role}`} classroom={classroom} role={role} session={session} dispatch={dispatch} />
      <AttendanceHistory classroomId={classroomId} role={role} />
    </>}
  </main>
}
