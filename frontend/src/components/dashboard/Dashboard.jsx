import StatCard from './StatCard'
import EmptyWidget from './EmptyWidget'

const stats = [
  { label: 'Classrooms', description: 'Your learning spaces, all in one place.', symbol: '▦' },
  { label: 'Weekly programs', description: 'A clear view of the week ahead.', symbol: '▤' },
  { label: 'Attendance', description: 'Your participation at a glance.', symbol: '✓' },
  { label: 'Progress', description: 'Every step of your learning journey.', symbol: '↗' },
]

export default function Dashboard() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-6 py-8 sm:px-10 sm:py-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-xs font-medium tracking-widest text-violet-300 uppercase">Overview</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Your learning, in focus.</h1><p className="mt-3 text-sm leading-6 text-slate-400">Welcome to LabQuest. Your next chapter starts here.</p></div>
        <span className="rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-medium text-emerald-300">Layout preview</span>
      </div>
      <p className="mb-6 rounded-lg border border-primary/25 bg-primary/10 px-4 py-3 text-sm leading-6 text-violet-200">This is a workspace preview. Widgets are placeholders; no live learning data is connected.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat) => <StatCard key={stat.label} {...stat} />)}</div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <EmptyWidget title="Your classrooms" subtitle="Learning spaces" heading="Room to explore" description="Your classrooms will appear here when classroom features become available.">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-xl bg-primary/15 text-2xl text-violet-300">▦</span>
        </EmptyWidget>
        <EmptyWidget title="Weekly programs" subtitle="Your schedule" heading="A fresh week ahead" description="Weekly learning plans and upcoming activities will have a home here.">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-xl bg-primary/15 text-2xl text-violet-300">▤</span>
        </EmptyWidget>
        <EmptyWidget title="Attendance overview" subtitle="Participation" heading="Show up. Keep growing." description="An overview of your attendance will appear once participation tracking is available.">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-success/10 text-2xl text-emerald-300">✓</span>
        </EmptyWidget>
        <EmptyWidget title="Learning progress" subtitle="Your journey" heading="Small steps, meaningful progress" description="Future milestones and learning progress will be shown here.">
          <div aria-hidden="true" className="flex h-12 items-end gap-2">{[20, 32, 26, 40, 48].map((height, index) => <span key={index} style={{ height }} className="w-5 rounded-t bg-primary/30" />)}</div>
        </EmptyWidget>
      </div>
      <footer className="mt-8 text-xs leading-5 text-slate-400">LabQuest · A space to learn and grow.</footer>
    </main>
  )
}
