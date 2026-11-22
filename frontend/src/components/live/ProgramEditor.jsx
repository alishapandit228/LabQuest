import { useState } from "react";
import { api } from "../../api/client";
import { Card, Field, Button, ActionStatus, inputClass } from "./Common";
import { useAction } from "./hooks";
const languages = ["C", "C++", "Java", "Python"];
export default function ProgramEditor({
  assignmentId,
  program,
  onSaved,
  onClose,
}) {
  const [allowed, setAllowed] = useState(
      program?.allowed_languages || ["Python"],
    ),
    [cases, setCases] = useState(
      program?.test_cases || [
        { input: "", expected_output: "", visibility: "public", marks: "1" },
      ],
    ),
    action = useAction();
  async function save(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const body = {
      title: data.title,
      problem_statement: data.problem_statement,
      hints: data.hints,
      input_format: data.input_format,
      output_format: data.output_format,
      constraints: data.constraints,
      explanation_prompt: data.explanation_prompt,
      marks: data.marks || null,
      allowed_languages: allowed,
      reference_solutions: allowed
        .filter((language) => data[`solution-${language}`]?.trim())
        .map((language) => ({ language, code: data[`solution-${language}`] })),
      test_cases: cases,
    };
    await action.run(async () => {
      await api(
        `/assignments/${assignmentId}/programs${program ? "/" + program.id : ""}`,
        { method: program ? "PUT" : "POST", body },
      );
      onSaved();
    }, "Program saved");
  }
  return (
    <Card title={program ? "Edit program" : "Add programming question"}>
      <form onSubmit={save} className="space-y-4">
        {[
          ["title", "Title", "text"],
          ["problem_statement", "Problem statement", "textarea"],
          ["input_format", "Input format", "textarea"],
          ["output_format", "Output format", "textarea"],
          ["constraints", "Constraints", "textarea"],
          ["hints", "Hints", "textarea"],
          ["explanation_prompt", "Required explanation prompt", "textarea"],
          ["marks", "Total marks (optional)", "number"],
        ].map(([key, label, type]) => (
          <Field
            key={key}
            name={key}
            label={label}
            type={type}
            required={[
              "title",
              "problem_statement",
              "explanation_prompt",
            ].includes(key)}
            defaultValue={
              program?.[key] ??
              (key === "explanation_prompt"
                ? "Explain your algorithm and its complexity."
                : "")
            }
            min={type === "number" ? "0.01" : undefined}
            step={type === "number" ? "0.01" : undefined}
          />
        ))}
        <fieldset>
          <legend className="font-medium">Permitted languages</legend>
          <div className="my-3 flex flex-wrap gap-5">
            {languages.map((language) => (
              <label key={language} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowed.includes(language)}
                  onChange={(e) =>
                    setAllowed(
                      e.target.checked
                        ? [...allowed, language]
                        : allowed.filter((item) => item !== language),
                    )
                  }
                />
                {language}
              </label>
            ))}
          </div>
        </fieldset>
        {allowed.map((language) => (
          <Field
            key={language}
            name={`solution-${language}`}
            label={`${language} reference solution · Faculty only`}
            type="textarea"
            defaultValue={
              program?.reference_solutions?.find((s) => s.language === language)
                ?.code || ""
            }
          />
        ))}
        <p className="text-sm text-slate-400">
          Solutions and tests may be incomplete in a draft. Publishing requires
          a solution for each language and valid test weights.
        </p>
        <h3 className="font-semibold">Test cases</h3>
        {cases.map((test, index) => (
          <fieldset
            key={index}
            className="min-w-0 space-y-3 rounded-lg border border-slate-500 p-4"
          >
            <legend>Case {index + 1}</legend>
            {["input", "expected_output", "marks"].map((key) => (
              <Field
                key={key}
                name={`case-${index}-${key}`}
                label={
                  key === "expected_output"
                    ? "Expected output"
                    : key === "marks"
                      ? "Mark weight"
                      : "Input"
                }
                type={key === "marks" ? "number" : "textarea"}
                value={test[key]}
                min={key === "marks" ? "0.01" : undefined}
                step={key === "marks" ? "0.01" : undefined}
                required={key === "marks"}
                onChange={(e) =>
                  setCases(
                    cases.map((c, i) =>
                      i === index ? { ...c, [key]: e.target.value } : c,
                    ),
                  )
                }
              />
            ))}
            <label className="block" htmlFor={`visibility-${index}`}>
              Visibility
            </label>
            <select
              id={`visibility-${index}`}
              value={test.visibility}
              className={inputClass}
              onChange={(e) =>
                setCases(
                  cases.map((c, i) =>
                    i === index ? { ...c, visibility: e.target.value } : c,
                  ),
                )
              }
            >
              <option value="public">Public sample</option>
              <option value="private">Private grading case</option>
            </select>
            <Button
              type="button"
              secondary
              onClick={() => setCases(cases.filter((_, i) => i !== index))}
            >
              Remove case
            </Button>
          </fieldset>
        ))}
        <Button
          type="button"
          secondary
          onClick={() =>
            setCases([
              ...cases,
              {
                input: "",
                expected_output: "",
                visibility: "public",
                marks: "1",
              },
            ])
          }
        >
          Add test case
        </Button>
        <div className="flex flex-wrap gap-3">
          <Button disabled={action.busy}>Save program</Button>
          <Button type="button" secondary onClick={onClose}>
            Cancel
          </Button>
        </div>
        <ActionStatus action={action} />
      </form>
    </Card>
  );
}
