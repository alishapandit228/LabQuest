export default function EmptyWidget({ title, subtitle, heading, description, children }) {
  return (
    <section className="flex flex-col rounded-2xl border border-white/10 bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-slate-300">{subtitle}</span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        {children}
        <h3 className="mt-4 text-sm font-medium">{heading}</h3>
        <p className="mt-2 max-w-xs text-sm leading-6 text-slate-400">{description}</p>
      </div>
    </section>
  )
}
