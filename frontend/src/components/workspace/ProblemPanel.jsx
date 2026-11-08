export default function ProblemPanel({ program, classroom, languages }) {
  return <section aria-label="Problem description" className="min-w-0 space-y-5 rounded-2xl border border-white/10 bg-card p-5">
    <div><h2 className="text-xl font-semibold">Problem</h2><p className="mt-2 text-sm text-violet-300">Week {program.week} · {classroom?.name} · {classroom?.code}</p></div>
    {[
      ['Problem statement', program.statement], ['Input format', program.input],
      ['Output format', program.output], ['Constraints', program.constraints],
      ['Supported languages', languages.join(' · ')], ['Total marks (sample)', program.marks],
    ].map(([title, content]) => <div key={title}><h3 className="text-sm font-semibold">{title}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{content}</p></div>)}
    <div><h3 className="text-sm font-semibold">Examples · Public samples only</h3>{program.tests.map((test, index) => <div key={index} className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">{[['Input', test.input], ['Expected output', test.output]].map(([label, value]) => <div key={label} className="min-w-0"><h4 className="text-xs text-slate-400">{label}</h4><pre className="mt-2 rounded-lg bg-sidebar p-3 text-sm whitespace-pre-wrap break-all">{value || '(empty)'}</pre></div>)}</div>)}</div>
  </section>
}
