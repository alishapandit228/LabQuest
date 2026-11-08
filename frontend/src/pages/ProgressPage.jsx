import { useState } from 'react'
import { usePreviewRole } from '../context/PreviewContext'
import { classrooms } from '../components/classrooms/sampleData'
import { average, classroomPrograms, facultyRows, studentRows, summarize } from '../components/progress/data'
import WeeklyProgress from '../components/progress/WeeklyProgress'
import StatCard from '../components/dashboard/StatCard'

const percent = (value) => value === null ? '—' : `${value}%`

export default function ProgressPage() {
  const { role, setRole } = usePreviewRole()
  const [classroomId, setClassroomId] = useState('')
  const [week, setWeek] = useState('all')
  const [studentId, setStudentId] = useState('')
  const classroom = classrooms.find((room) => room.id === classroomId)
  const weeks = [...new Set(classroomPrograms(classroomId).map((program) => program.week))].sort((a, b) => a - b)
  const students = facultyRows(classroomId, week)
  const selected = students.find((student) => student.id === studentId)
  const rows = studentRows(classroomId, 0, week)
  const summary = summarize(rows)
  const stats = role === 'student' ? [
    ['Programs assigned', summary.assigned], ['Programs completed', summary.completed],
    ['Attendance', percent(students[0]?.attendance ?? null)], ['Average marks', percent(summary.averageMarks)],
  ] : [
    ['Total students', classroom?.members.length ?? 0],
    ['Average completion', percent(average(students.map((student) => student.completion)))],
    ['Average attendance', percent(average(students.map((student) => student.attendance)))],
    ['Average marks', percent(average(students.map((student) => student.averageMarks)))],
  ]
  function changeClassroom(value) { setClassroomId(value); setWeek('all'); setStudentId('') }
  return <main id="main-content" tabIndex={-1} className="mx-auto min-w-0 max-w-7xl px-6 py-8 sm:px-10">
    <h1 className="text-3xl font-bold">Progress</h1>
    <p className="my-6 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-violet-200">Demonstration data only · These scores, attendance percentages, and statuses are illustrative fixtures, not real submissions or grades. They are independent of the attendance session preview. Nothing is saved.</p>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <div><label htmlFor="progress-classroom" className="text-sm font-medium">Sample classroom</label><select id="progress-classroom" value={classroomId} onChange={(event) => changeClassroom(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3"><option value="">Select a classroom</option>{classrooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.code}</option>)}</select></div>
      <div><label htmlFor="progress-role" className="text-sm font-medium">Preview only · View as</label><select id="progress-role" value={role} onChange={(event) => { setRole(event.target.value); setWeek('all'); setStudentId('') }} aria-describedby="progress-role-help" className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3"><option value="student">Student</option><option value="faculty">Faculty</option></select></div>
      {role === 'faculty' && <div><label htmlFor="progress-week" className="text-sm font-medium">Week filter</label><select id="progress-week" value={week} disabled={!weeks.length} onChange={(event) => { setWeek(event.target.value); setStudentId('') }} className="mt-2 w-full rounded-lg border border-slate-500 bg-card p-3 disabled:opacity-50"><option value="all">All weeks</option>{weeks.map((item) => <option key={item} value={item}>Week {item}</option>)}</select></div>}
    </div>
    <p id="progress-role-help" className="my-5 text-sm leading-6 text-slate-400">Switches the UI preview only, not identity or permissions. Student view represents the first sample classroom member. Week filters affect completion and scores; attendance is the overall sample percentage.</p>
    {!classroom ? <EmptyState title="Select a classroom" text="Choose a sample classroom to explore student and faculty progress." /> : !rows.length ? <EmptyState title="No progress data yet" text="This classroom has no sample weekly progress. No submissions or grades are implied." /> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([label, value]) => <StatCard key={label} label={label} value={value} description="Demonstration data only" symbol="↗" />)}</div>
      <p className="mt-4 text-xs leading-6 text-slate-400">Average marks show percentages over evaluated sample programs only; unevaluated programs are excluded. Faculty marks average these student percentages, excluding students with no sample scores.</p>
      {role === 'student' ? <><section className="mt-6 rounded-2xl border border-white/10 bg-card p-5"><h2 className="font-semibold">Program completion · Sample</h2><label htmlFor="student-completion" className="mt-3 block text-sm text-slate-300">{summary.completed} of {summary.assigned} programs completed ({summary.completion}%)</label><progress id="student-completion" max="100" value={summary.completion} className="mt-3 h-3 w-full accent-primary" /></section><WeeklyProgress rows={rows} name={classroom.members[0]} /></> : <>
        <section className="mt-6 min-w-0 rounded-2xl border border-white/10 bg-card p-5"><h2 className="text-xl font-semibold">Student progress · Sample only</h2><p className="mt-2 text-sm leading-6 text-slate-400">Select a student to explore weekly progress. Attention labels are fixed sample labels, not automated decisions or penalties.</p><div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Demonstration classroom student progress for selected week</caption><thead className="text-slate-400"><tr>{['Student', 'Completed / assigned', 'Attendance', 'Average marks', 'Sample status'].map((label) => <th key={label} scope="col" className="px-3 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{students.map((student) => <tr key={student.id} className="border-t border-white/10"><th scope="row" className="px-3 py-4 font-medium"><button type="button" onClick={() => setStudentId(student.id)} aria-pressed={student.id === studentId} aria-controls="student-detail" className="rounded text-left text-violet-300 underline underline-offset-4">{student.name}</button></th><td className="px-3 py-4">{student.completed} / {student.assigned} ({percent(student.completion)})</td><td className="px-3 py-4">{percent(student.attendance)}</td><td className="px-3 py-4">{percent(student.averageMarks)}</td><td className={`px-3 py-4 ${student.label.startsWith('Needs') ? 'text-amber-300' : 'text-slate-300'}`}>{student.label}</td></tr>)}</tbody></table></div></section>
        <div id="student-detail" aria-live="polite">{selected ? <><WeeklyProgress rows={studentRows(classroomId, selected.index, week)} name={selected.name} /><button type="button" onClick={() => setStudentId('')} className="mt-4 rounded-lg border border-slate-500 px-4 py-2 text-sm">Close student detail</button></> : <p className="mt-6 text-sm text-slate-400">Select a student above to view their weekly detail.</p>}</div>
      </>}
    </>}
  </main>
}

function EmptyState({ title, text }) {
  return <section className="rounded-2xl border border-dashed border-slate-500 bg-card p-8"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 text-sm text-slate-300">{text}</p></section>
}
