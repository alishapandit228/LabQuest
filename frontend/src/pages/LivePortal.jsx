import SnapshotComparison from "../components/live/SnapshotComparison";
import { useNow } from "../components/live/hooks";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { usePreviewRole } from "../context/PreviewContext";
import {
  Page,
  Card,
  Field,
  Button,
  ClassroomSelect,
  ActionStatus,
  Feedback,
  inputClass,
} from "../components/live/Common";
import { useResource, useAction } from "../components/live/hooks";

export function LiveDashboard() {
  const { user, role } = usePreviewRole(),
    rooms = useResource("/classrooms"),
    notifications = useResource("/notifications");
  if (role === "admin") return <LiveAdmin />;
  return (
    <Page title={`Welcome, ${user.full_name}`}>
      <Card
        title={role === "faculty" ? "Faculty workspace" : "Student workspace"}
      >
        <p className="text-slate-300">
          {role === "faculty"
            ? "Create assignments, activate lab sessions, and monitor real submissions."
            : "Open your classroom, attend the active lab, and continue your assignments."}
        </p>
        <div className="flex flex-wrap gap-5">
          {[
            ["/classrooms", "Classrooms"],
            ["/weekly-programs", "Assignments"],
            ["/attendance", "Active lab sessions"],
            ["/progress", "Progress"],
          ].map(([to, label]) => (
            <Link key={to} to={to} className="text-violet-300 underline">
              {label}
            </Link>
          ))}
        </div>
      </Card>
      <Feedback {...rooms} />
      <div className="grid gap-5 md:grid-cols-2">
        {rooms.data?.map((room) => (
          <DashboardRoom key={room.id} room={room} />
        ))}
      </div>
      {rooms.data?.length === 0 && (
        <Card title="No classrooms yet">
          <Link to="/classrooms" className="text-violet-300 underline">
            {role === "faculty" ? "Create a classroom" : "Join your classroom"}
          </Link>
        </Card>
      )}
      <Card title="Notifications">
        <Feedback {...notifications} />
        {notifications.data?.length === 0 && <p>No notifications yet.</p>}
        {notifications.data?.map((notice) => (
          <div
            key={notice.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-3"
          >
            <Link
              to={notice.link}
              className="text-sm text-violet-300 underline"
            >
              {notice.message}
            </Link>
            {!notice.is_read && (
              <Button
                secondary
                onClick={async () => {
                  try {
                    await api(`/notifications/${notice.id}/read`, {
                      method: "POST",
                    });
                    notifications.reload();
                  } catch {
                    /* A failed read does not hide the notification. */
                  }
                }}
              >
                Mark read
              </Button>
            )}
          </div>
        ))}
      </Card>
    </Page>
  );
}
function DashboardRoom({ room }) {
  const now = useNow();
  const progress = useResource(`/classrooms/${room.id}/progress`),
    sessions = useResource(`/classrooms/${room.id}/sessions`),
    assignments = useResource(`/classrooms/${room.id}/assignments`),
    recent = useResource(`/classrooms/${room.id}/recent-results`);
  const active = sessions.data?.find(
    (row) => !row.ends_at && new Date(row.deadline).getTime() > now,
  );
  return (
    <Card title={room.name}>
      <Feedback
        error={
          progress.error || sessions.error || assignments.error || recent.error
        }
      />
      {active && (
        <p className="text-emerald-300">
          Active lab until {new Date(active.deadline).toLocaleTimeString()}
        </p>
      )}
      {progress.data?.map((row) => (
        <p key={row.student_id} className="text-sm text-slate-300">
          {row.student_name}: {row.completed}/{row.assigned} completed ·{" "}
          {row.marks_earned} marks · {row.pending} pending
        </p>
      ))}
      <h3 className="font-semibold">Weekly assignments</h3>
      {assignments.data?.length === 0 && <p>No assignments available yet.</p>}
      {assignments.data?.slice(-4).map((assignment) => (
        <Link
          key={assignment.id}
          to={`/assignments/${assignment.id}`}
          className="block text-sm text-violet-300 underline"
        >
          Week {assignment.week_number}: {assignment.title} ·{" "}
          {assignment.status}
        </Link>
      ))}
      <h3 className="font-semibold">Recent results</h3>
      {recent.data?.length === 0 && <p>No attempts yet.</p>}
      {recent.data?.map((attempt) => (
        <Link
          key={attempt.id}
          to={`/workspace/${attempt.program_id}`}
          className="block text-sm text-violet-300 underline"
        >
          {attempt.program_title} · {attempt.kind} · {attempt.status}
          {attempt.score !== null &&
            ` · ${attempt.score}/${attempt.possible} marks`}
        </Link>
      ))}
      <Link
        to={`/weekly-programs?classroom=${room.id}`}
        className="text-violet-300 underline"
      >
        Open assignments
      </Link>
    </Card>
  );
}

export function LiveAttendance() {
  const now = useNow();
  const [params, setParams] = useSearchParams(),
    id = params.get("classroom") || "",
    { role } = usePreviewRole(),
    resource = useResource(id ? `/classrooms/${id}/sessions` : null),
    history = useResource(id ? `/classrooms/${id}/attendance` : null),
    action = useAction();
  const active = resource.data?.find(
    (row) => !row.ends_at && new Date(row.deadline).getTime() > now,
  );
  async function act(path, body) {
    await action.run(async () => {
      await api(path, { method: "POST", body });
      resource.reload();
      history.reload();
    }, "Session updated");
  }
  return (
    <Page title="Lab sessions and attendance">
      <ClassroomSelect
        value={id}
        onChange={(classroom) => setParams(classroom ? { classroom } : {})}
      />
      <Feedback {...resource} />
      {id && (
        <Card title={active ? "Active lab session" : "No active lab session"}>
          {active ? (
            <>
              <p>Deadline: {new Date(active.deadline).toLocaleString()}</p>
              <p className="text-sm text-slate-300">
                {active.carry_forward
                  ? "Previous incomplete assignments remain available during this session."
                  : "Assignment deadlines are enforced."}
              </p>
              {role === "faculty" ? (
                <Button
                  disabled={action.busy}
                  onClick={() => act(`/sessions/${active.id}/end`)}
                >
                  End session
                </Button>
              ) : (
                <Button
                  disabled={action.busy}
                  onClick={() => act(`/sessions/${active.id}/attend`)}
                >
                  Enter active lab and record attendance
                </Button>
              )}
            </>
          ) : role === "faculty" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const values = new FormData(e.currentTarget);
                act(`/classrooms/${id}/sessions`, {
                  duration_minutes: Number(values.get("duration")),
                  carry_forward: values.get("carry") === "on",
                });
              }}
            >
              <Field
                name="duration"
                label="Session duration (minutes)"
                type="number"
                min="1"
                max="480"
                required
                defaultValue="120"
              />
              <label className="flex items-center gap-2">
                <input name="carry" type="checkbox" defaultChecked />
                Carry forward incomplete assignments
              </label>
              <Button disabled={action.busy}>Start lab session</Button>
            </form>
          ) : (
            <p>Your faculty will activate the next lab session.</p>
          )}
          <p className="text-sm text-slate-400">
            Attendance requires an authenticated, enrolled student entering the
            active session. No attendance code is used. Opening this page alone
            does not mark attendance.
          </p>
          <ActionStatus action={action} />
        </Card>
      )}
      {id && (
        <Card title="Attendance history">
          <Feedback {...history} />
          {history.data?.length === 0 && <p>No session records yet.</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Attendance history</caption>
              <thead>
                <tr>
                  {["Session start", "Student", "Status"].map((label) => (
                    <th key={label} className="p-3" scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.data?.map((row) => (
                  <tr
                    key={`${row.session_id}-${row.student_id}`}
                    className="border-t border-white/10"
                  >
                    <td className="p-3">
                      {new Date(row.starts_at).toLocaleString()}
                    </td>
                    <td className="p-3">{row.student_name}</td>
                    <td className="p-3">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </Page>
  );
}
export function LiveProgress() {
  const [id, setId] = useState(""),
    resource = useResource(id ? `/classrooms/${id}/progress` : null),
    { role, token } = usePreviewRole(),
    [error, setError] = useState("");
  async function download() {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || "/api/v1"}/classrooms/${id}/report.csv`,
        {
          headers: { Authorization: `Bearer ${token}` },
          credentials: "include",
        },
      );
      if (!response.ok)
        throw new Error(
          "Report download failed. Refresh your session and try again.",
        );
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "labquest-progress.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <Page title="Progress">
      <ClassroomSelect value={id} onChange={setId} />
      <Feedback {...resource} />
      <Feedback error={error} />
      {role === "faculty" && id && (
        <Button onClick={download}>Export classroom CSV</Button>
      )}
      {resource.data?.length === 0 && (
        <Card title="No enrolled students">
          Invite students to join this classroom.
        </Card>
      )}
      {resource.data?.map((row) => (
        <Card key={row.student_id} title={row.student_name}>
          <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
            {[
              ["Assigned", row.assigned],
              ["Completed", row.completed],
              ["Pending", row.pending],
              ["Attendance", `${row.attendance_percentage}%`],
              ["Marks earned", row.marks_earned],
              ["Failed attempts", row.failed_attempts],
              ["XP", row.xp],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-slate-400">{label}</p>
                <p className="mt-2 text-xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <label htmlFor={`completion-${row.student_id}`}>
            Completion: {row.completion_percentage}%
          </label>
          <progress
            id={`completion-${row.student_id}`}
            value={row.completion_percentage}
            max="100"
            className="w-full accent-primary"
          />
          {row.badges.map((badge) => (
            <span
              key={badge}
              className="inline-block rounded-full bg-primary/15 px-3 py-2 text-xs text-violet-200"
            >
              {badge}
            </span>
          ))}
          {row.programs.length === 0 && <p>No published programs yet.</p>}
          {row.programs.map((program) => (
            <div
              key={program.id}
              className="flex flex-wrap justify-between gap-3 border-t border-white/10 pt-3 text-sm"
            >
              <Link
                to={`/workspace/${program.id}`}
                className="text-violet-300 underline"
              >
                {program.title}
              </Link>
              <span>
                {program.status} · {program.score ?? "Not evaluated"} /{" "}
                {program.possible ?? "—"}
              </span>
            </div>
          ))}
        </Card>
      ))}
    </Page>
  );
}
export function LiveIntegrity() {
  const [filters, setFilters] = useState({
    student_id: "",
    program_id: "",
    review_status: "",
  });
  const { role } = usePreviewRole(),
    [id, setId] = useState(""),
    resource = useResource(
      role === "faculty" && id ? `/classrooms/${id}/integrity` : null,
    );
  return (
    <Page title="Smart Coding Integrity">
      {role === "faculty" ? (
        <>
          <ClassroomSelect
            value={id}
            onChange={(value) => {
              setId(value);
              setFilters({ student_id: "", program_id: "", review_status: "" });
            }}
          />
          <Feedback {...resource} />
          <p className="text-sm leading-6 text-slate-300">
            Manual review only. Paste size and changed-code snapshots are
            context, not proof of misconduct. No automatic penalties or AI
            judgments.
          </p>
          {resource.data?.length === 0 && (
            <Card title="No submissions to review">
              Submitted work will appear here after students use an active lab.
            </Card>
          )}
          {resource.data && (
            <div className="grid gap-4 md:grid-cols-3">
              {[
                [
                  "student_id",
                  "Student",
                  [
                    ...new Map(
                      resource.data.map((row) => [
                        row.student_id,
                        row.student_name,
                      ]),
                    ),
                  ],
                ],
                [
                  "program_id",
                  "Program",
                  [
                    ...new Map(
                      resource.data.map((row) => [
                        row.program_id,
                        row.program_title,
                      ]),
                    ),
                  ],
                ],
                [
                  "review_status",
                  "Review status",
                  ["Pending", "Under Review", "Reviewed"].map((status) => [
                    status,
                    status,
                  ]),
                ],
              ].map(([key, label, options]) => (
                <div key={key}>
                  <label htmlFor={"integrity-" + key}>{label}</label>
                  <select
                    id={"integrity-" + key}
                    className={inputClass}
                    value={filters[key]}
                    onChange={(e) =>
                      setFilters({ ...filters, [key]: e.target.value })
                    }
                  >
                    <option value="">All</option>
                    {options.map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
          {resource.data?.length > 0 &&
            !resource.data.some((row) =>
              Object.entries(filters).every(
                ([key, value]) => !value || row[key] === value,
              ),
            ) && <p>No submissions match these filters.</p>}
          {resource.data
            ?.filter((row) =>
              Object.entries(filters).every(
                ([key, value]) => !value || row[key] === value,
              ),
            )
            .map((row) => (
              <ReviewCard key={row.id} row={row} reload={resource.reload} />
            ))}
        </>
      ) : (
        <Card title="Your coding activity">
          <p>
            Your coding workspace explains draft autosave, paste metadata, and
            snapshots. Faculty review information is private.
          </p>
          <Link to="/weekly-programs" className="text-violet-300 underline">
            Open your assignments
          </Link>
        </Card>
      )}
    </Page>
  );
}
function ReviewCard({ row, reload }) {
  const action = useAction();
  return (
    <Card title={`${row.student_name} · ${row.program_title} · ${row.status}`}>
      <p className="text-sm">
        {row.language} · {row.score ?? "—"}/{row.possible ?? "—"}
      </p>
      <p className="whitespace-pre-wrap text-sm">
        Explanation: {row.explanation || "Not provided"}
      </p>
      <details>
        <summary className="cursor-pointer">
          Submitted code and draft snapshots
        </summary>
        <pre className="my-3 whitespace-pre-wrap break-all text-xs">
          {row.code}
        </pre>
        {row.draft_activity?.map((activity, i) => (
          <div key={i}>
            <p>Large-paste events: {activity.paste_events.length}</p>
            {activity.snapshots.map((snapshot, j) => (
              <details key={j}>
                <summary className="cursor-pointer text-sm">
                  {snapshot.timestamp} · {snapshot.language}
                </summary>
                <pre className="whitespace-pre-wrap break-all text-xs">
                  {snapshot.code}
                </pre>
              </details>
            ))}
          </div>
        ))}
      </details>
      <SnapshotComparison
        snapshots={
          row.draft_activity?.flatMap((activity) => activity.snapshots) || []
        }
      />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          data.alerts_examined = data.alerts_examined === "on";
          action.run(async () => {
            await api(`/jobs/${row.id}/review`, {
              method: "PATCH",
              body: data,
            });
            reload();
          }, "Review saved; no automated penalty applied");
        }}
      >
        <Field
          name="notes"
          label="Faculty review notes"
          type="textarea"
          defaultValue={row.review_notes}
        />
        <label htmlFor={`status-${row.id}`}>
          Review status
          <select
            id={`status-${row.id}`}
            name="status"
            defaultValue={row.review_status}
            className={inputClass}
          >
            {["Pending", "Under Review", "Reviewed"].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            name="alerts_examined"
            defaultChecked={row.alerts_examined}
          />
          Mark alerts as examined
        </label>
        <Button disabled={action.busy}>Save manual review</Button>
        <ActionStatus action={action} />
      </form>
    </Card>
  );
}

export function LiveAdmin() {
  const users = useResource("/admin/users"),
    overview = useResource("/admin/overview"),
    classrooms = useResource("/admin/classrooms"),
    audit = useResource("/admin/audit"),
    settings = useResource("/admin/settings"),
    action = useAction();
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    await action.run(async () => {
      await api("/admin/users", {
        method: "POST",
        body: Object.fromEntries(new FormData(form)),
      });
      form.reset();
      users.reload();
      audit.reload();
    }, "Account created");
  }
  return (
    <Page title="Administration">
      <Feedback
        error={
          users.error ||
          overview.error ||
          classrooms.error ||
          audit.error ||
          settings.error
        }
      />
      <Card title="System overview">
        {overview.data && (
          <p>
            {overview.data.users} accounts · {overview.data.classrooms}{" "}
            classrooms · {overview.data.queued_jobs} queued jobs · Database{" "}
            {overview.data.database} · Worker {overview.data.worker} · Execution{" "}
            {overview.data.execution_ready ? "ready" : "unavailable"} · SMTP{" "}
            {overview.data.smtp_configured ? "configured" : "not configured"}
          </p>
        )}
      </Card>
      <Card title="Create faculty or student account">
        <form onSubmit={create} className="space-y-4">
          <Field name="full_name" label="Full name" required />
          <Field name="email" label="College email" type="email" required />
          <Field
            name="password"
            label="Temporary password (share securely)"
            type="password"
            required
            minLength={12}
          />
          <label htmlFor="new-role">
            Role
            <select id="new-role" name="role" className={inputClass}>
              <option value="faculty">Faculty</option>
              <option value="student">Student</option>
            </select>
          </label>
          <Button disabled={action.busy}>Create authorized account</Button>
        </form>
      </Card>
      <Card title="Accounts">
        {users.data?.map((user) => (
          <div
            key={user.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-3 text-sm"
          >
            <span>
              {user.full_name} · {user.email} · {user.role} ·{" "}
              {user.is_active ? "Active" : "Inactive"}
            </span>
            {user.role !== "admin" && (
              <Button
                secondary
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    await api(`/admin/users/${user.id}`, {
                      method: "PATCH",
                      body: { is_active: !user.is_active },
                    });
                    users.reload();
                    audit.reload();
                  }, "Account status updated")
                }
              >
                {user.is_active ? "Deactivate" : "Activate"}
              </Button>
            )}
          </div>
        ))}
      </Card>
      <Card title="Academic settings">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            action.run(async () => {
              await api("/admin/settings", {
                method: "PUT",
                body: {
                  departments: String(values.get("departments"))
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                  semesters: String(values.get("semesters"))
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                },
              });
              settings.reload();
            }, "Academic settings saved");
          }}
        >
          <Field
            key={JSON.stringify(settings.data)}
            name="departments"
            label="Departments (comma-separated)"
            defaultValue={
              settings.data
                ?.find((setting) => setting.key === "academic")
                ?.value.departments?.join(", ") || ""
            }
          />
          <Field
            name="semesters"
            label="Semesters (comma-separated)"
            defaultValue={
              settings.data
                ?.find((setting) => setting.key === "academic")
                ?.value.semesters?.join(", ") || ""
            }
          />
          <Button disabled={action.busy}>Save settings</Button>
        </form>
      </Card>
      <Card title="Classrooms">
        {classrooms.data?.map((room) => (
          <p key={room.id} className="text-sm">
            {room.name} · {room.subject} · Owner {room.owner_id}
          </p>
        ))}
      </Card>
      <Card title="Audit log">
        {audit.data?.length === 0 && <p>No administrative actions yet.</p>}
        {audit.data?.map((entry) => (
          <p key={entry.id} className="break-all text-xs leading-6">
            {new Date(entry.created_at).toLocaleString()} · {entry.action} ·{" "}
            {entry.target}
          </p>
        ))}
      </Card>
      <ActionStatus action={action} />
    </Page>
  );
}
