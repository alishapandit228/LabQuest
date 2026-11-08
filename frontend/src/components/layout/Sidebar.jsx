const navigation = ['Dashboard', 'Classrooms', 'Weekly Programs', 'Attendance', 'Progress']

export default function Sidebar() {
  return (
    <aside className="border-b border-white/10 bg-sidebar lg:fixed lg:inset-y-0 lg:w-64 lg:border-r lg:border-b-0">
      <div className="px-6 py-7">
        <a href="#main-content" className="flex items-center gap-3 text-xl font-bold tracking-tight">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-primary text-sm">LQ</span>
          LabQuest
        </a>
        <p className="mt-3 text-xs tracking-widest text-slate-400 uppercase">Your learning workspace</p>
      </div>
      <nav aria-label="Main navigation" className="hidden px-4 pb-6 lg:block">
        <Navigation />
      </nav>
      <details className="group px-4 pb-4 lg:hidden">
        <summary className="cursor-pointer rounded-lg border border-white/15 px-4 py-3 font-medium">Navigation</summary>
        <nav aria-label="Mobile navigation" className="pt-3"><Navigation /></nav>
      </details>
      <div className="absolute bottom-6 hidden px-6 text-xs text-slate-400 lg:block">Learn. Build. Make progress.</div>
    </aside>
  )
}

function Navigation() {
  return (
    <ul className="space-y-2">
      {navigation.map((label, index) => (
        <li key={label}>
          {index === 0 ? (
            <a href="#main-content" aria-current="page" className="flex items-center gap-3 rounded-lg bg-primary/20 px-4 py-3 font-medium text-violet-200">
              <span aria-hidden="true" className="size-2 rounded-full bg-primary" />{label}
            </a>
          ) : (
            <span aria-disabled="true" className="flex items-center justify-between gap-2 rounded-lg px-4 py-3 text-sm text-slate-400">
              {label}<span className="text-[10px] text-slate-500">Soon</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
