import { Link } from 'react-router-dom'

export default function AuthLayout({ title, description, children }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <a href="#auth-main" className="sr-only fixed top-3 left-3 z-50 rounded-lg bg-primary px-4 py-3 focus:not-sr-only">Skip to form</a>
      <aside className="flex flex-col justify-between bg-gradient-to-br from-sidebar via-violet-950 to-sidebar px-6 py-8 sm:px-12 lg:p-16">
        <Link to="/login" className="flex w-fit items-center gap-3 text-2xl font-bold"><span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-primary text-sm">LQ</span>LabQuest</Link>
        <div className="mt-6 lg:my-20">
          <p className="text-xs font-medium tracking-widest text-violet-300 uppercase">Your learning workspace</p>
          <h2 className="mt-4 max-w-lg text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">Learn together.<br />Build what’s next.</h2>
          <p className="mt-5 max-w-md text-sm leading-7 text-slate-300">A shared space for college classrooms, weekly programs, attendance, and your learning journey.</p>
        </div>
        <p className="mt-6 hidden text-sm text-violet-200 lg:block">One workspace. More possibilities.</p>
      </aside>
      <main id="auth-main" tabIndex={-1} className="flex items-center justify-center px-6 py-10 sm:px-12 lg:py-16">
        <div className="w-full max-w-md">
          <p className="text-xs font-medium tracking-widest text-violet-300 uppercase">Account access · UI preview</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">{description}</p>
          <p id="backend-notice" className="my-6 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-violet-200">Form submission is unavailable until backend integration. No account, email, or password changes will be made. Use sample details to explore this preview.</p>
          {children}
          <Link to="/dashboard" className="mt-8 block text-center text-sm text-violet-300 underline underline-offset-4">Explore the dashboard preview</Link>
        </div>
      </main>
    </div>
  )
}
