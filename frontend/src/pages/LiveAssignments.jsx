import { useState } from "react";
import {
  Link,
  useParams,
  useSearchParams,
  useNavigate,
} from "react-router-dom";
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
} from "../components/live/Common";
import { useResource, useAction } from "../components/live/hooks";
import ProgramEditor from "../components/live/ProgramEditor";

export function LiveWeeklyPrograms() {
  const [params, setParams] = useSearchParams(),
    id = params.get("classroom") || "",
    { role } = usePreviewRole(),
    resource = useResource(id ? `/classrooms/${id}/assignments` : null),
    action = useAction(),
    navigate = useNavigate();
  async function create(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    await action.run(async () => {
      const result = await api(`/classrooms/${id}/assignments`, {
        method: "POST",
        body: {
          ...values,
          week_number: Number(values.week_number),
          deadline: values.deadline
            ? new Date(values.deadline).toISOString()
            : null,
        },
      });
      navigate(`/assignments/${result.id}`);
    }, "Assignment created");
  }
  return (
    <Page title="Weekly assignments">
      <ClassroomSelect
        value={id}
        onChange={(classroom) => setParams(classroom ? { classroom } : {})}
      />
      <Feedback {...resource} />
      {!id && (
        <Card title="Choose a classroom">
          Select your classroom to view weekly assignments.
        </Card>
      )}
      {id && role === "faculty" && (
        <Card title="Create a weekly assignment">
          <form onSubmit={create} className="space-y-4">
            <Field
              name="week_number"
              label="Week number"
              type="number"
              min="1"
              required
            />
            <Field name="title" label="Title" required />
            <Field name="description" label="Instructions" type="textarea" />
            <Field
              name="deadline"
              label="Assignment deadline (optional)"
              type="datetime-local"
            />
            <Button disabled={action.busy}>Create draft</Button>
            <ActionStatus action={action} />
          </form>
        </Card>
      )}
      {resource.data?.length === 0 && (
        <Card title="No assignments yet">
          {role === "faculty"
            ? "Create a draft above."
            : "Your faculty has not published assignments yet."}
        </Card>
      )}
      {resource.data?.map((assignment) => (
        <details
          key={assignment.id}
          className="rounded-2xl border border-white/10 bg-card p-5"
        >
          <summary className="cursor-pointer font-semibold">
            Week {assignment.week_number} · {assignment.title} ·{" "}
            {assignment.status}
          </summary>
          <div className="mt-4 space-y-3">
            <p className="text-sm text-slate-300">{assignment.description}</p>
            <p className="text-sm">{assignment.programs.length} programs</p>
            <Link
              to={`/assignments/${assignment.id}`}
              className="text-violet-300 underline"
            >
              Open assignment →
            </Link>
          </div>
        </details>
      ))}
    </Page>
  );
}
export function LiveAssignmentDetail() {
  const params = useParams(),
    id = params.assignmentId || params.programId,
    resource = useResource(`/assignments/${id}`),
    { role } = usePreviewRole(),
    action = useAction(),
    navigate = useNavigate(),
    [editing, setEditing] = useState(null),
    [adding, setAdding] = useState(false);
  const assignment = resource.data;
  async function request(path, method = "POST", body) {
    await action.run(async () => {
      await api(path, { method, body });
      resource.reload();
    }, "Assignment updated");
  }
  async function move(index, direction) {
    const ids = assignment.programs.map((p) => p.id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    await request(`/assignments/${id}/reorder`, "POST", { program_ids: ids });
  }
  return (
    <Page title={assignment?.title || "Assignment"}>
      <Link to="/weekly-programs" className="text-violet-300 underline">
        ← Weekly assignments
      </Link>
      <Feedback {...resource} />
      {assignment && (
        <>
          <Card title={`Week ${assignment.week_number} · ${assignment.status}`}>
            <p className="whitespace-pre-wrap text-slate-300">
              {assignment.description}
            </p>
            <p className="text-sm text-slate-400">
              Deadline:{" "}
              {assignment.deadline
                ? new Date(assignment.deadline).toLocaleString()
                : "Session deadline applies"}
            </p>
            {role === "faculty" && (
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={action.busy}
                  onClick={() =>
                    request(
                      `/assignments/${id}/${assignment.status === "draft" ? "publish" : "unpublish"}`,
                    )
                  }
                >
                  {assignment.status === "draft"
                    ? "Publish assignment"
                    : "Unpublish to edit"}
                </Button>
                <Button
                  secondary
                  disabled={action.busy}
                  onClick={() => {
                    if (confirm("Delete this assignment and its questions?"))
                      action.run(async () => {
                        await api(`/assignments/${id}`, { method: "DELETE" });
                        navigate("/weekly-programs");
                      });
                  }}
                >
                  Delete assignment
                </Button>
              </div>
            )}
          </Card>
          {role === "faculty" && assignment.status === "draft" && (
            <>
              <Card title="Edit assignment">
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = Object.fromEntries(
                      new FormData(e.currentTarget),
                    );
                    request(`/assignments/${id}`, "PATCH", data);
                  }}
                >
                  <Field
                    name="title"
                    label="Title"
                    required
                    defaultValue={assignment.title}
                  />
                  <Field
                    name="description"
                    label="Instructions"
                    type="textarea"
                    defaultValue={assignment.description}
                  />
                  <Button disabled={action.busy}>Save instructions</Button>
                </form>
              </Card>
              <Button onClick={() => setAdding(!adding)}>
                {adding ? "Close program form" : "Add programming question"}
              </Button>
            </>
          )}
          {(adding || editing) && assignment.status === "draft" && (
            <ProgramEditor
              key={editing?.id || "new"}
              assignmentId={id}
              program={editing}
              onClose={() => {
                setEditing(null);
                setAdding(false);
              }}
              onSaved={() => {
                setEditing(null);
                setAdding(false);
                resource.reload();
              }}
            />
          )}
          {assignment.programs.length === 0 && (
            <Card title="No programs yet">
              Faculty can add questions while this assignment is a draft.
            </Card>
          )}
          {assignment.programs.map((program, index) => (
            <Card key={program.id} title={`${index + 1}. ${program.title}`}>
              <p className="whitespace-pre-wrap text-sm leading-7 text-slate-300">
                {program.problem_statement}
              </p>
              {[
                ["Input format", program.input_format],
                ["Output format", program.output_format],
                ["Constraints", program.constraints],
                ["Hints", program.hints],
              ]
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <h3 className="text-sm font-semibold">{label}</h3>
                    <p className="whitespace-pre-wrap text-sm text-slate-300">
                      {value}
                    </p>
                  </div>
                ))}
              <p className="text-sm">
                Languages: {program.allowed_languages.join(" · ")} · Marks:{" "}
                {program.marks ?? "Weighted test total"}
              </p>
              {program.test_cases
                .filter(
                  (test) => role === "faculty" || test.visibility === "public",
                )
                .map((test, i) => (
                  <details
                    key={i}
                    className="min-w-0 rounded-lg bg-sidebar p-3"
                  >
                    <summary className="cursor-pointer text-sm">
                      {test.visibility} test {i + 1} · {test.marks} marks
                    </summary>
                    <pre className="mt-3 whitespace-pre-wrap break-all text-xs">
                      Input: {test.input}
                      {"\n"}Expected: {test.expected_output}
                    </pre>
                  </details>
                ))}
              {role === "student" && (
                <Link
                  to={`/workspace/${program.id}`}
                  className="inline-block rounded-lg bg-primary px-4 py-3 text-sm font-semibold"
                >
                  Open Coding Workspace
                </Link>
              )}
              {role === "faculty" && assignment.status === "draft" && (
                <div className="flex flex-wrap gap-3">
                  <Button
                    secondary
                    onClick={() => {
                      setEditing(program);
                      setAdding(false);
                    }}
                  >
                    Edit question and grading
                  </Button>
                  <Button
                    secondary
                    disabled={index === 0 || action.busy}
                    onClick={() => move(index, -1)}
                  >
                    Move up
                  </Button>
                  <Button
                    secondary
                    disabled={
                      index === assignment.programs.length - 1 || action.busy
                    }
                    onClick={() => move(index, 1)}
                  >
                    Move down
                  </Button>
                  <Button
                    secondary
                    onClick={() => {
                      if (confirm("Delete this question?"))
                        request(
                          `/assignments/${id}/programs/${program.id}`,
                          "DELETE",
                        );
                    }}
                  >
                    Delete question
                  </Button>
                </div>
              )}
            </Card>
          ))}
          <ActionStatus action={action} />
        </>
      )}
    </Page>
  );
}
