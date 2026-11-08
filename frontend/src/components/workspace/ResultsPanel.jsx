export default function ResultsPanel({ program }) {
  return <section id="workspace-results" aria-labelledby="results-heading" className="mt-6 min-w-0 rounded-2xl border border-white/10 bg-card p-5">
    <h2 id="results-heading" className="text-lg font-semibold">Console / Results</h2>
    <p className="mt-3 text-sm leading-6 text-violet-200">Execution unavailable until backend integration. No code has been run or submitted; no results or grades are generated.</p>
    <p className="mt-2 text-sm text-slate-400">Public sample cases below are reference data, not execution output. Hidden test-case values are not included.</p>
    <div className="mt-5 grid gap-4 sm:grid-cols-2">{program.tests.map((test, index) => <div key={index} className="min-w-0 rounded-xl border border-white/10 p-4"><h3 className="text-sm font-medium">Public sample {index + 1} · {test.weight} sample marks</h3><p className="mt-3 text-xs text-slate-400">Sample input</p><pre className="mt-2 text-sm whitespace-pre-wrap break-all">{test.input || '(empty)'}</pre><p className="mt-3 text-xs text-slate-400">Expected sample output</p><pre className="mt-2 text-sm whitespace-pre-wrap break-all">{test.output}</pre></div>)}</div>
  </section>
}
