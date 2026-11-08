import { Link } from 'react-router-dom'

export default function WeeklyProgress({ rows, name }) {
  return <section className="mt-6 min-w-0 rounded-2xl border border-white/10 bg-card p-5">
    <h2 className="text-xl font-semibold">{name} · Weekly progress preview</h2>
    {!rows.length ? <p className="mt-4 text-sm text-slate-300">No progress data for this selection.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Demonstration weekly program progress and sample scores</caption><thead className="text-slate-400"><tr>{['Week', 'Program', 'Status', 'Sample marks'].map((label) => <th key={label} scope="col" className="px-3 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-t border-white/10"><td className="px-3 py-4">{row.week}</td><th scope="row" className="min-w-40 px-3 py-4 font-medium"><Link to={`/weekly-programs/${row.id}`} className="text-violet-300 underline underline-offset-4">{row.title}</Link></th><td className={`px-3 py-4 ${row.progressStatus === 'Completed' ? 'text-emerald-300' : 'text-slate-300'}`}>{row.progressStatus}</td><td className="px-3 py-4 text-slate-300">{row.earned === null ? `Not evaluated / ${row.marks}` : `${row.earned} / ${row.marks}`}</td></tr>)}</tbody></table></div>}
  </section>
}
