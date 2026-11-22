import { NavLink } from "react-router-dom";
import { usePreviewRole } from "../../context/PreviewContext";
export default function Sidebar() {
  const { role } = usePreviewRole();
  const items =
    role === "admin"
      ? [
          ["/dashboard", "Dashboard"],
          ["/admin", "Administration"],
        ]
      : [
          ["/dashboard", "Dashboard"],
          ["/classrooms", "Classrooms"],
          ["/weekly-programs", "Weekly Programs"],
          ["/attendance", "Attendance"],
          ["/progress", "Progress"],
          ["/integrity", "Smart Integrity"],
        ];
  const navigation = (
    <ul className="space-y-2">
      {items.map(([to, label]) => (
        <li key={to}>
          <NavLink
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium ${isActive ? "bg-primary/20 text-violet-200" : "text-slate-300 hover:bg-white/5"}`
            }
          >
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
  return (
    <aside className="border-b border-white/10 bg-sidebar lg:fixed lg:inset-y-0 lg:w-64 lg:border-r lg:border-b-0">
      <div className="px-6 py-7">
        <NavLink
          to="/dashboard"
          className="flex items-center gap-3 text-xl font-bold"
        >
          <span
            aria-hidden="true"
            className="grid size-10 place-items-center rounded-xl bg-primary text-sm"
          >
            LQ
          </span>
          LabQuest
        </NavLink>
        <p className="mt-3 text-xs tracking-widest text-slate-400 uppercase">
          Your learning workspace
        </p>
      </div>
      <nav aria-label="Main navigation" className="hidden px-4 pb-6 lg:block">
        {navigation}
      </nav>
      <details className="px-4 pb-4 lg:hidden">
        <summary className="cursor-pointer rounded-lg border border-white/15 px-4 py-3">
          Navigation
        </summary>
        <nav aria-label="Mobile navigation" className="pt-3">
          {navigation}
        </nav>
      </details>
    </aside>
  );
}
