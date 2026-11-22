import { useId } from "react";
import { useResource } from "./hooks";

export const inputClass =
  "mt-2 w-full rounded-lg border border-slate-500 bg-background p-3 text-sm";
export function Feedback({ error, loading }) {
  return (
    <>
      {loading && (
        <p role="status" className="my-4 text-sm text-slate-300">
          Loading…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="my-4 rounded-lg border border-rose-400/40 bg-rose-400/10 p-4 text-sm text-rose-200"
        >
          {error}
        </p>
      )}
    </>
  );
}
export function Page({ title, children }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto min-w-0 max-w-7xl space-y-6 px-5 py-8 sm:px-10"
    >
      <h1 className="text-3xl font-bold">{title}</h1>
      {children}
    </main>
  );
}
export function Card({ title, children }) {
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-card p-5">
      {title && <h2 className="text-xl font-semibold">{title}</h2>}
      {children}
    </section>
  );
}
export function Field({
  name,
  label,
  type = "text",
  value,
  onChange,
  required = false,
  ...props
}) {
  const id = useId();
  const attributes = {
    id,
    name,
    value,
    onChange,
    required,
    className: inputClass,
    ...props,
  };
  return (
    <div>
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      {type === "textarea" ? (
        <textarea {...attributes} rows={4} />
      ) : (
        <input {...attributes} type={type} />
      )}
    </div>
  );
}
export function Button({ children, secondary = false, ...props }) {
  return (
    <button
      {...props}
      className={`rounded-lg px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${secondary ? "border border-slate-500" : "bg-primary hover:bg-violet-500"}`}
    >
      {children}
    </button>
  );
}
export function ActionStatus({ action }) {
  return (
    <>
      <Feedback error={action.error} />
      <p role="status" className="text-sm text-violet-200">
        {action.message}
      </p>
    </>
  );
}
export function ClassroomSelect({ value, onChange }) {
  const resource = useResource("/classrooms");
  return (
    <>
      <label htmlFor="classroom" className="block text-sm font-medium">
        Classroom
      </label>
      <select
        id="classroom"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        <option value="">Select a classroom</option>
        {resource.data?.map((room) => (
          <option key={room.id} value={room.id}>
            {room.name} · {room.subject}
          </option>
        ))}
      </select>
      <Feedback {...resource} />
    </>
  );
}
