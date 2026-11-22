import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { usePreviewRole } from "../context/PreviewContext";
import { createDrafts, languageModes } from "../components/workspace/drafts";
import useLocalIntegrity from "../components/integrity/useLocalIntegrity";
import {
  Page,
  Card,
  Field,
  Button,
  ActionStatus,
  Feedback,
  inputClass,
} from "../components/live/Common";
import { useResource, useAction } from "../components/live/hooks";
const CodeEditor = lazy(() => import("../components/workspace/CodeEditor"));

export default function LiveWorkspace() {
  const { programId } = useParams(),
    resource = useResource(`/programs/${programId}`);
  return (
    <Page title={resource.data?.programs[0]?.title || "Coding workspace"}>
      <Feedback {...resource} />
      {resource.data && (
        <WorkspaceSession
          key={programId}
          program={resource.data.programs[0]}
          assignment={resource.data}
        />
      )}
    </Page>
  );
}
function WorkspaceSession({ program, assignment }) {
  const services = useResource("/service-status");
  const { user } = usePreviewRole(),
    [language, setLanguage] = useState(program.allowed_languages[0]),
    [drafts, setDrafts] = useState(() =>
      createDrafts(program.allowed_languages),
    ),
    [ready, setReady] = useState(false),
    [saved, setSaved] = useState("Loading your drafts…"),
    [stdin, setStdin] = useState(""),
    [explanation, setExplanation] = useState(""),
    [jobId, setJobId] = useState(""),
    [result, setResult] = useState(null),
    [pollError, setPollError] = useState("");
  const action = useAction(),
    exit = useRef(null),
    history = useResource(`/programs/${program.id}/submissions`),
    integrity = useLocalIntegrity(drafts);
  const key = useCallback(
    (lang) => `labquest:draft:${user.id}:${program.id}:${lang}`,
    [user.id, program.id],
  );
  const [attendanceMessage, setAttendanceMessage] = useState("");
  const activeSessionId = assignment.active_session?.id;
  useEffect(() => {
    if (!activeSessionId) return;
    let live = true;
    api(`/sessions/${activeSessionId}/attend`, { method: "POST" })
      .then(() => {
        if (live)
          setAttendanceMessage(
            "Attendance verified for this active lab session.",
          );
      })
      .catch((error) => {
        if (live)
          setAttendanceMessage(
            `Attendance could not be verified: ${error.message}`,
          );
      });
    return () => {
      live = false;
    };
  }, [activeSessionId]);
  const { restore } = integrity;
  const reloadHistory = history.reload;
  useEffect(() => {
    let live = true;
    api(`/programs/${program.id}/drafts`)
      .then((rows) => {
        if (!live) return;
        const initial = createDrafts(program.allowed_languages);
        for (const lang of program.allowed_languages) {
          const remote = rows.find((row) => row.language === lang);
          let local;
          try {
            local = JSON.parse(localStorage.getItem(key(lang)) || "null");
          } catch {
            local = null;
          }
          initial[lang] =
            local && (!remote || local.updated_at > remote.updated_at)
              ? local.code
              : (remote?.code ?? initial[lang]);
        }
        restore(
          rows.flatMap((row) => row.snapshots || []),
          rows.flatMap((row) => row.paste_events || []),
          initial,
        );
        setDrafts(initial);
        setReady(true);
        setSaved("Drafts restored");
      })
      .catch((e) => {
        if (live) {
          const initial = createDrafts(program.allowed_languages);
          for (const lang of program.allowed_languages) {
            try {
              const local = JSON.parse(
                localStorage.getItem(key(lang)) || "null",
              );
              if (typeof local?.code === "string") initial[lang] = local.code;
            } catch {
              /* Local storage may be unavailable. */
            }
          }
          setDrafts(initial);
          setReady(true);
          setSaved(
            `Server drafts unavailable: ${e.message}. Local editing still works.`,
          );
        }
      });
    return () => {
      live = false;
    };
  }, [program.id, program.allowed_languages, key, restore]);
  useEffect(() => {
    if (!ready) return;
    const code = drafts[language];
    try {
      localStorage.setItem(
        key(language),
        JSON.stringify({ code, updated_at: new Date().toISOString() }),
      );
    } catch {
      /* Private browsing/quota: server autosave remains available. */
    }
    let live = true;
    const timer = setTimeout(() => {
      setSaved("Saving…");
      api(`/programs/${program.id}/drafts`, {
        method: "PUT",
        body: {
          language,
          code,
          snapshots: integrity.snapshots.filter((s) => s.language === language),
          paste_events: integrity.pasteEvents,
        },
      })
        .then(() => {
          if (live) setSaved("Saved to server");
        })
        .catch((e) => {
          if (live)
            setSaved(
              `Server save failed: ${e.message}. Draft kept locally if storage is available.`,
            );
        });
    }, 1000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [
    ready,
    language,
    drafts,
    integrity.snapshots,
    integrity.pasteEvents,
    program.id,
    key,
  ]);
  useEffect(() => {
    if (!jobId) return;
    let live = true,
      timer;
    async function poll() {
      try {
        const row = await api(`/jobs/${jobId}`);
        if (!live) return;
        setResult(row);
        if (["queued", "running"].includes(row.status))
          timer = setTimeout(poll, 1500);
        else reloadHistory();
      } catch (e) {
        if (live) setPollError(e.message);
      }
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [jobId, reloadHistory]);
  async function queue(kind) {
    if (kind === "submit" && !explanation.trim()) {
      await action.run(() =>
        Promise.reject(new Error("Explain your approach before submitting.")),
      );
      return;
    }
    await action.run(async () => {
      await api(`/programs/${program.id}/drafts`, {
        method: "PUT",
        body: {
          language,
          code: drafts[language],
          snapshots: integrity.snapshots.filter(
            (snapshot) => snapshot.language === language,
          ),
          paste_events: integrity.pasteEvents,
        },
      });
      const row = await api(`/programs/${program.id}/jobs`, {
        method: "POST",
        body: { language, code: drafts[language], stdin, explanation, kind },
      });
      setPollError("");
      setResult(row);
      setJobId(row.id);
    }, "Execution job queued");
  }
  const working = result && ["queued", "running"].includes(result.status);
  return (
    <>
      <Link
        to={`/assignments/${assignment.id}`}
        className="text-violet-300 underline"
      >
        ← Assignment
      </Link>
      <p className="text-sm leading-6 text-slate-300">
        Attend an active lab session before running or submitting. Drafts
        autosave locally and to your account. No private grading inputs or
        reference solutions are displayed.
      </p>
      {attendanceMessage && (
        <p role="status" className="text-sm text-slate-300">
          {attendanceMessage}
        </p>
      )}
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <Card title="Problem">
          <p className="whitespace-pre-wrap leading-7">
            {program.problem_statement}
          </p>
          {[
            ["Input", program.input_format],
            ["Output", program.output_format],
            ["Constraints", program.constraints],
            ["Hints", program.hints],
          ]
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <div key={label}>
                <h3 className="font-semibold">{label}</h3>
                <p className="whitespace-pre-wrap text-sm text-slate-300">
                  {value}
                </p>
              </div>
            ))}
          <p>Marks: {program.marks || "Weighted test total"}</p>
          {program.test_cases.map((test, i) => (
            <pre
              key={i}
              className="rounded bg-sidebar p-3 text-xs whitespace-pre-wrap break-all"
            >
              Public example {i + 1}
              {"\n"}Input: {test.input}
              {"\n"}Expected: {test.expected_output}
            </pre>
          ))}
          <Link to="/attendance" className="text-violet-300 underline">
            Open active lab session / attendance
          </Link>
        </Card>
        <Card title="Code editor">
          <label htmlFor="code-language">Language</label>
          <select
            id="code-language"
            className={inputClass}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {program.allowed_languages.map((lang) => (
              <option key={lang}>{lang}</option>
            ))}
          </select>
          <p className="text-xs text-slate-300">
            F6 leaves the editor. Ctrl+M toggles Tab focus navigation.
          </p>
          <a
            href="#editor-exit"
            className="text-violet-300 underline"
            onClick={() => exit.current?.focus()}
          >
            Skip code editor
          </a>
          {ready ? (
            <Suspense fallback={<p>Loading editor…</p>}>
              <CodeEditor
                language={languageModes[language]}
                value={drafts[language]}
                onChange={(value) =>
                  setDrafts((current) => ({
                    ...current,
                    [language]: value || "",
                  }))
                }
                onExit={() => exit.current?.focus()}
                onPaste={integrity.recordPaste}
              />
            </Suspense>
          ) : (
            <p>Loading drafts…</p>
          )}
          <a
            id="editor-exit"
            ref={exit}
            href="#console"
            className="inline-block text-violet-300 underline"
          >
            Go to console
          </a>
          <p role="status" className="text-xs text-slate-300">
            {saved}
          </p>
          <Field
            name="stdin"
            label="Run input"
            type="textarea"
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            maxLength={10000}
          />
          <Field
            name="explanation"
            label={
              program.explanation_prompt ||
              "Explain your approach (required for submission)"
            }
            type="textarea"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            maxLength={10000}
          />
          <div className="flex gap-3">
            <Button
              disabled={
                !ready ||
                action.busy ||
                working ||
                !services.data?.execution_available
              }
              onClick={() => queue("run")}
            >
              Run Code
            </Button>
            <Button
              disabled={
                !ready ||
                action.busy ||
                working ||
                !services.data?.execution_available
              }
              onClick={() => queue("submit")}
            >
              Submit Code
            </Button>
          </div>
          {services.data && !services.data.execution_available && (
            <p role="status" className="text-sm text-amber-200">
              {services.data.detail} Editing and autosave remain available.
            </p>
          )}
          <Feedback error={services.error} />
          <ActionStatus action={action} />
        </Card>
      </div>
      <section id="console" data-job-id={result?.id || ""}>
        <Card title="Console and evaluation results">
          <Feedback error={pollError} />
          {!result && (
            <p className="text-sm text-slate-400">
              Run your code or submit it to receive server-evaluated results.
            </p>
          )}
          {result && (
            <>
              <p role="status">Status: {result.status}</p>
              {result.score !== null && result.score !== undefined && (
                <p>
                  Marks: {result.score} / {result.possible}
                </p>
              )}
              <pre className="whitespace-pre-wrap break-all text-sm">
                {result.results?.stdout}
                {result.results?.stderr}
                {result.results?.detail}
              </pre>
              {result.results?.status && <p>{result.results.status}</p>}
              {result.results?.tests?.map((test) => (
                <div
                  key={test.number}
                  className="rounded border border-white/10 p-3"
                >
                  <p>
                    {test.visibility === "private"
                      ? "Private grading case"
                      : "Public sample"}{" "}
                    {test.number}: {test.passed ? "Passed" : "Not passed"} ·{" "}
                    {test.status}
                  </p>
                  {test.visibility === "public" && (
                    <pre className="mt-2 whitespace-pre-wrap break-all text-xs">
                      {test.stderr || test.stdout}
                    </pre>
                  )}
                </div>
              ))}
            </>
          )}
        </Card>
      </section>
      <Card title="Coding integrity and privacy">
        <p className="text-sm leading-6 text-slate-300">
          Only genuine large-paste size metadata is recorded (200 characters or
          10 lines); pasted text is not separately collected. Pasting is not
          proof of misconduct. Changed-code snapshots are captured about every
          60 seconds, capped at 10, and saved with your draft for manual faculty
          review. No keylogging, tab tracking, screen recording, or AI
          detection.
        </p>
        <p role="status">
          Large-paste alerts: {integrity.pasteEvents.length} · Changed-code
          snapshots: {integrity.snapshots.length}
        </p>
      </Card>
      <Card title="Attempt history">
        <Feedback {...history} />
        {history.data?.length === 0 && <p>No attempts yet.</p>}
        {history.data?.map((row) => (
          <button
            key={row.id}
            data-submission-id={row.id}
            onClick={() => {
              setJobId(row.id);
              setResult(row);
            }}
            className="block w-full rounded-lg border border-white/10 p-3 text-left text-sm"
          >
            {new Date(row.created_at).toLocaleString()} · {row.kind} ·{" "}
            {row.status}{" "}
            {row.score !== null ? `· ${row.score}/${row.possible}` : ""}
          </button>
        ))}
      </Card>
    </>
  );
}
