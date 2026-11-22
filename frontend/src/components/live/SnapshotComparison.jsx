import { useId, useState } from "react";
import { inputClass } from "./Common";
export default function SnapshotComparison({ snapshots }) {
  const prefix = useId(),
    [left, setLeft] = useState(0),
    [right, setRight] = useState(1);
  if (!snapshots.length)
    return (
      <p className="text-sm text-slate-400">
        No changed-code snapshot was captured before this attempt.
      </p>
    );
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      {[
        ["Earlier snapshot", left, setLeft],
        ["Later snapshot", Math.min(right, snapshots.length - 1), setRight],
      ].map(([label, index, set]) => (
        <div key={label} className="min-w-0">
          <label htmlFor={prefix + label.replaceAll(" ", "-")} className="text-sm">
            {label}
          </label>
          <select
            id={prefix + label.replaceAll(" ", "-")}
            value={index}
            className={inputClass}
            onChange={(e) => set(Number(e.target.value))}
          >
            {snapshots.map((snapshot, i) => (
              <option key={i} value={i}>
                {snapshot.timestamp} · {snapshot.language}
              </option>
            ))}
          </select>
          <pre className="mt-3 rounded bg-sidebar p-3 text-xs whitespace-pre-wrap break-all">
            {snapshots[index]?.code}
          </pre>
        </div>
      ))}
    </div>
  );
}
