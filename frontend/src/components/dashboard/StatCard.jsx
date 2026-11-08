export default function StatCard({ label, description, symbol, value }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-300">{label}</h2>
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-primary/15 text-violet-300">{symbol}</span>
      </div>
      <p className="mt-4 text-3xl font-semibold">{value ?? <>—<span className="sr-only">No data yet</span></>}</p>
      <p className="mt-2 text-xs leading-5 text-slate-400">{description}</p>
    </article>
  )
}
