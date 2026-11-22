import Invitations from "../components/live/Invitations";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { usePreviewRole } from "../context/PreviewContext";
import {
  Page,
  Card,
  Field,
  Button,
  ActionStatus,
  Feedback,
} from "../components/live/Common";
import { useResource, useAction } from "../components/live/hooks";

export function LiveClassrooms() {
  const { role } = usePreviewRole(),
    rooms = useResource("/classrooms"),
    action = useAction();
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    await action.run(
      async () => {
        await api(role === "faculty" ? "/classrooms" : "/classrooms/join", {
          method: "POST",
          body: data,
        });
        rooms.reload();
        form.reset();
      },
      role === "faculty" ? "Classroom created" : "You joined the classroom",
    );
  }
  return (
    <Page title="Classrooms">
      <Card
        title={role === "faculty" ? "Create a classroom" : "Join a classroom"}
      >
        <form onSubmit={submit} className="space-y-4">
          {role === "faculty" ? (
            <>
              <Field
                name="name"
                label="Classroom name"
                required
                maxLength={120}
              />
              <Field
                name="subject"
                label="Subject / course code"
                required
                maxLength={160}
              />
              <Field
                name="description"
                label="Description"
                type="textarea"
                maxLength={5000}
              />
            </>
          ) : (
            <Field
              name="join_code"
              label="Faculty-issued classroom code"
              required
              maxLength={64}
            />
          )}
          <Button disabled={action.busy}>
            {role === "faculty" ? "Create classroom" : "Join classroom"}
          </Button>
          <ActionStatus action={action} />
        </form>
      </Card>
      <Feedback {...rooms} />
      {rooms.data?.length === 0 && (
        <Card title="No classrooms yet">
          {role === "faculty"
            ? "Create your first classroom above."
            : "Ask your faculty for a classroom invitation code."}
        </Card>
      )}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {rooms.data?.map((room) => (
          <Card key={room.id} title={room.name}>
            <p className="text-sm text-slate-300">{room.subject}</p>
            <p className="text-sm text-slate-400">{room.description}</p>
            <Link
              to={`/classrooms/${room.id}`}
              className="text-violet-300 underline"
            >
              Open classroom →
            </Link>
          </Card>
        ))}
      </div>
    </Page>
  );
}
export function LiveClassroomDetail() {
  const { classroomId: id } = useParams(),
    navigate = useNavigate(),
    { role } = usePreviewRole(),
    resource = useResource(`/classrooms/${id}`),
    roster = useResource(
      role === "faculty" ? `/classrooms/${id}/students` : null,
    ),
    action = useAction();
  async function edit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    await action.run(async () => {
      await api(`/classrooms/${id}`, { method: "PATCH", body });
      resource.reload();
    }, "Classroom updated");
  }
  return (
    <Page title={resource.data?.name || "Classroom"}>
      <Link to="/classrooms" className="text-violet-300 underline">
        ← Classrooms
      </Link>
      <Feedback {...resource} />
      {resource.data && (
        <>
          <Card title={resource.data.subject}>
            <p className="text-slate-300">{resource.data.description}</p>
            <Link
              to={`/weekly-programs?classroom=${id}`}
              className="text-violet-300 underline"
            >
              Weekly assignments
            </Link>
            {role === "faculty" && (
              <p className="break-all text-sm">
                Private invitation code: <code>{resource.data.join_code}</code>
              </p>
            )}
          </Card>
          {role === "faculty" ? (
            <>
              <Card title="Edit classroom">
                <form onSubmit={edit} className="space-y-4">
                  <Field
                    key={resource.data.name}
                    name="name"
                    label="Name"
                    required
                    defaultValue={resource.data.name}
                  />
                  <Field
                    name="subject"
                    label="Subject"
                    required
                    defaultValue={resource.data.subject}
                  />
                  <Field
                    name="description"
                    label="Description"
                    type="textarea"
                    defaultValue={resource.data.description || ""}
                  />
                  <Button disabled={action.busy}>Save classroom</Button>
                </form>
              </Card>
              <Invitations classroomId={id} />
              <Card title="Enrolled students">
                <Feedback {...roster} />
                {roster.data?.length === 0 && (
                  <p>No students have joined yet.</p>
                )}
                <ul className="divide-y divide-white/10">
                  {roster.data?.map((student) => (
                    <li
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <span>
                        {student.full_name} · {student.email}
                      </span>
                      <Button
                        secondary
                        onClick={() => {
                          if (
                            confirm(
                              `Remove ${student.full_name} from this classroom?`,
                            )
                          )
                            action.run(async () => {
                              await api(
                                `/classrooms/${id}/students/${student.id}`,
                                { method: "DELETE" },
                              );
                              roster.reload();
                            }, "Membership removed");
                        }}
                      >
                        Remove member
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
              <Button
                secondary
                onClick={() => {
                  if (
                    confirm(
                      "Delete this classroom? Assignments must be explicitly removed first.",
                    )
                  )
                    action.run(async () => {
                      await api(`/classrooms/${id}`, { method: "DELETE" });
                      navigate("/classrooms");
                    }, "Classroom deleted");
                }}
              >
                Delete classroom
              </Button>
            </>
          ) : (
            <Button
              secondary
              onClick={() => {
                if (confirm("Leave this classroom?"))
                  action.run(async () => {
                    await api(`/classrooms/${id}/leave`, { method: "POST" });
                    navigate("/classrooms");
                  }, "You left the classroom");
              }}
            >
              Leave classroom
            </Button>
          )}
          <ActionStatus action={action} />
        </>
      )}
    </Page>
  );
}
