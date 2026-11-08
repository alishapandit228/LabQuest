import { sampleHistory } from './state'

export default function AttendanceHistory({ classroomId, role }) {
  const history = sampleHistory[classroomId] || []
  return <section className="mt-6 min-w-0 rounded-2xl border border-white/10 bg-card p-5">
    <h2 className="text-xl font-semibold">Attendance history · Sample only</h2>
    <p className="mt-2 text-sm leading-6 text-slate-400">Static demonstration sessions. Local Start, End, and code entry do not create history records.</p>
    {!history.length ? <p className="mt-5 rounded-lg border border-dashed border-slate-500 p-4 text-sm text-slate-300">No sample session history for this classroom.</p> : <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Sample attendance history for selected classroom</caption><thead className="text-slate-400"><tr>{['Session', 'Status', role === 'faculty' ? 'Sample present / total' : 'Your sample attendance'].map((label) => <th key={label} scope="col" className="px-3 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{history.map((entry) => <tr key={entry.id} className="border-t border-white/10"><th scope="row" className="px-3 py-4 font-medium">{entry.label}</th><td className="px-3 py-4 text-slate-300">{entry.status}</td><td className="px-3 py-4 text-slate-300">{role === 'faculty' ? `${entry.present} / ${entry.total}` : entry.student}</td></tr>)}</tbody></table></div>}
  </section>
}
