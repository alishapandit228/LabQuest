import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
const suffix = randomUUID().slice(0, 8);
const facultyEmail = `faculty-${suffix}@example.edu`,
  studentEmail = `student-${suffix}@example.edu`;
const password = `Test-only-${randomUUID()}!`;
const base = process.env.LABQUEST_BASE_URL || "http://localhost:8080";
async function signIn(page, email, pass) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Welcome,|Administration/,
  );
}

test("admin → faculty → student → execution gate → results and attendance", async ({
  browser,
}) => {
  test.skip(
    !process.env.E2E_ADMIN_PASSWORD,
    "Requires an explicitly bootstrapped disposable *_e2e database",
  );
  const adminContext = await browser.newContext({ baseURL: base }),
    facultyContext = await browser.newContext({ baseURL: base }),
    studentContext = await browser.newContext({ baseURL: base });
  const admin = await adminContext.newPage(),
    faculty = await facultyContext.newPage(),
    student = await studentContext.newPage();
  const errors = [];
  for (const page of [admin, faculty, student])
    page.on("pageerror", (error) => errors.push(error.message));
  try {
    await signIn(
      admin,
      process.env.E2E_ADMIN_EMAIL,
      process.env.E2E_ADMIN_PASSWORD,
    );
    await admin
      .getByLabel("Full name", { exact: true })
      .fill("E2E Faculty " + suffix);
    await admin.getByLabel("College email", { exact: true }).fill(facultyEmail);
    await admin
      .getByLabel("Temporary password (share securely)")
      .fill(password);
    await admin
      .getByRole("button", { name: "Create authorized account" })
      .click();
    await expect(
      admin.getByRole("status").filter({ hasText: "Account created" }),
    ).toBeVisible();
    await signIn(faculty, facultyEmail, password);
    await faculty
      .getByRole("link", { name: "Classrooms", exact: true })
      .first()
      .click();
    await faculty.getByLabel("Classroom name").fill("E2E Lab " + suffix);
    await faculty.getByLabel("Subject / course code").fill("CS101");
    await faculty
      .getByRole("button", { name: "Create classroom", exact: true })
      .click();
    await faculty.getByRole("link", { name: "Open classroom →" }).click();
    const classroomId = new URL(faculty.url()).pathname.split("/").pop();
    const code = await faculty.locator("code").textContent();
    await student.goto("/dashboard");
    await expect(student).toHaveURL(/\/login/);
    await student.goto("/register");
    await student
      .getByLabel("Full name", { exact: true })
      .fill("E2E Student " + suffix);
    await student.getByLabel("Email", { exact: true }).fill(studentEmail);
    await student.getByLabel("Password", { exact: true }).fill(password);
    await student
      .getByLabel("Confirm password", { exact: true })
      .fill("does-not-match");
    await student
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await expect(student.getByText("Passwords must match.")).toBeVisible();
    await student
      .getByLabel("Confirm password", { exact: true })
      .fill(password);
    await student
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await expect(student).toHaveURL(/\/login/);
    await signIn(student, studentEmail, password);
    await student.reload();
    await expect(student.getByRole("heading", { level: 1 })).toContainText(
      "Welcome,",
    );
    await student
      .getByRole("link", { name: "Classrooms", exact: true })
      .first()
      .click();
    await student.getByLabel("Faculty-issued classroom code").fill("INVALID");
    await student
      .getByRole("button", { name: "Join classroom", exact: true })
      .click();
    await expect(student.getByRole("alert")).toBeVisible();
    await student.getByLabel("Faculty-issued classroom code").fill(code);
    await student
      .getByRole("button", { name: "Join classroom", exact: true })
      .click();
    await expect(
      student.getByRole("status").filter({ hasText: "You joined" }),
    ).toBeVisible();
    await faculty.goto(`/weekly-programs?classroom=${classroomId}`);
    await faculty.getByLabel("Week number").fill("1");
    await faculty.getByLabel("Title", { exact: true }).fill("E2E Addition");
    await faculty.getByRole("button", { name: "Create draft" }).click();
    await expect(faculty.getByRole("heading", { level: 1 })).toHaveText(
      "E2E Addition",
    );
    const assignmentId = new URL(faculty.url()).pathname.split("/").pop();
    await faculty
      .getByRole("button", { name: "Add programming question" })
      .click();
    await faculty
      .getByLabel("Title", { exact: true })
      .last()
      .fill("Sum integers");
    await faculty
      .getByLabel("Problem statement")
      .fill("Read two integers and print their sum.");
    await faculty.getByLabel("Total marks (optional)").fill("10");
    for (const language of ["C", "C++", "Java"])
      await faculty
        .getByRole("checkbox", { name: language, exact: true })
        .check();
    for (const [language, code] of Object.entries({
      C: '#include <stdio.h>\nint main(){int a,b;scanf("%d%d",&a,&b);printf("%d",a+b);}',
      "C++":
        "#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b;}",
      Java: "import java.util.*; public class Main { public static void main(String[] args){ Scanner s=new Scanner(System.in); System.out.println(s.nextInt()+s.nextInt()); }}",
    }))
      await faculty
        .getByLabel(`${language} reference solution · Faculty only`, {
          exact: true,
        })
        .fill(code);
    await faculty
      .getByLabel("Python reference solution · Faculty only")
      .fill("# FACULTY_REFERENCE_ONLY\nprint(sum(map(int,input().split())))");
    await faculty.locator('[name="case-0-input"]').fill("2 3");
    await faculty.locator('[name="case-0-expected_output"]').fill("5");
    await faculty.locator('[name="case-0-marks"]').fill("4");
    await faculty
      .getByRole("button", { name: "Add test case", exact: true })
      .click();
    await faculty.locator('[name="case-1-input"]').fill("-999 1000");
    await faculty.locator('[name="case-1-expected_output"]').fill("1");
    await faculty.locator('[name="case-1-marks"]').fill("6");
    await faculty
      .getByLabel("Visibility", { exact: true })
      .last()
      .selectOption("private");
    await faculty
      .getByRole("button", { name: "Save program", exact: true })
      .click();
    await expect(
      faculty.getByRole("heading", { name: "1. Sum integers" }),
    ).toBeVisible();
    await faculty
      .getByRole("button", { name: "Publish assignment", exact: true })
      .click();
    await expect(
      faculty.getByRole("heading", { name: "Week 1 · published" }),
    ).toBeVisible();
    await faculty.goto("/attendance");
    await faculty
      .getByLabel("Classroom", { exact: true })
      .selectOption(classroomId);
    await faculty.getByRole("button", { name: "Start lab session" }).click();
    await expect(
      faculty.getByRole("heading", { name: "Active lab session" }),
    ).toBeVisible();
    await student.goto(`/attendance?classroom=${classroomId}`);
    await student
      .getByRole("button", { name: "Enter active lab and record attendance" })
      .click();
    await expect(
      student.getByRole("status").filter({ hasText: "Session updated" }),
    ).toBeVisible();
    await student.goto(`/assignments/${assignmentId}`);
    await expect(
      student.getByRole("heading", { name: "1. Sum integers" }),
    ).toBeVisible();
    await expect(student.getByText("FACULTY_REFERENCE_ONLY")).toHaveCount(0);
    await expect(student.getByText("-999 1000", { exact: true })).toHaveCount(
      0,
    );
    await student.getByRole("link", { name: "Open Coding Workspace" }).click();
    const editor = student.getByRole("textbox", { name: /Code editor/ });
    await editor.waitFor();
    await editor.focus();
    await student.keyboard.press("Control+a");
    await student.keyboard.insertText("print(sum(map(int,input().split())))");
    await student.locator("#code-language").selectOption("Java");
    await expect(student.locator(".view-lines")).toContainText(
      "public class Main",
    );
    await student.locator("#code-language").selectOption("C");
    await expect(student.locator(".view-lines")).toContainText("stdio.h");
    await student.locator("#code-language").selectOption("C++");
    await expect(student.locator(".view-lines")).toContainText("iostream");
    await student.locator("#code-language").selectOption("Python");
    await expect(student.locator(".view-lines")).toContainText("sum(");
    await student.getByLabel("Run input").fill("2 3");
    await student
      .getByLabel("Explain your algorithm and its complexity.")
      .fill("I parse two integers and add them in constant time.");
    async function execute(label) {
      if (process.env.E2E_EXECUTION_SUPPORTED === "0") {
        await expect(
          student.getByRole("button", { name: label, exact: true }),
        ).toBeDisabled();
        const id = await student.evaluate(
          async (kind) => {
            const csrf = document.cookie
              .split("; ")
              .find((v) => v.startsWith("labquest_csrf="))
              .split("=")[1];
            const token = (
              await (
                await fetch("/api/v1/auth/refresh", {
                  method: "POST",
                  credentials: "include",
                  headers: { "X-CSRF-Token": csrf },
                })
              ).json()
            ).access_token;
            const response = await fetch(
              "/api/v1/programs/" +
                location.pathname.split("/").pop() +
                "/jobs",
              {
                method: "POST",
                credentials: "include",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: "Bearer " + token,
                },
                body: JSON.stringify({
                  kind,
                  language: "Python",
                  code: "print(sum(map(int,input().split())))",
                  stdin: "2 3",
                  explanation: "I add two integers.",
                }),
              },
            );
            if (response.status !== 202)
              throw new Error("Execution gate request did not queue safely");
            return (await response.json()).id;
          },
          label === "Run Code" ? "run" : "submit",
        );
        await student.reload();
        await student.locator(`[data-submission-id="${id}"]`).click();
        await expect(
          student.locator("#console").getByRole("status"),
        ).toContainText("error", { timeout: 30000 });
        return id;
      }
      const [response] = await Promise.all([
        student.waitForResponse(
          (r) => r.request().method() === "POST" && r.url().endsWith("/jobs"),
        ),
        student.getByRole("button", { name: label, exact: true }).click(),
      ]);
      expect(response.status()).toBe(202);
      const id = (await response.json()).id;
      await expect(student.locator("#console")).toHaveAttribute(
        "data-job-id",
        id,
      );
      await expect(
        student.locator("#console").getByRole("status"),
      ).toContainText(
        process.env.E2E_EXECUTION_SUPPORTED === "0" ? "error" : "completed",
        { timeout: 90000 },
      );
      return id;
    }
    await execute("Run Code");
    if (process.env.E2E_EXECUTION_SUPPORTED !== "0")
      await expect(student.locator("#console")).toContainText("5");
    else
      await expect(student.locator("#console")).toContainText(
        /disabled|unavailable/,
      );
    const jobId = await execute("Submit Code");
    if (process.env.E2E_EXECUTION_SUPPORTED !== "0")
      await expect(student.locator("#console")).toContainText("Marks: 10 / 10");
    else await expect(student.locator("#console")).not.toContainText("Marks:");
    const studentJob = await student.evaluate(async (id) => {
      const response = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: {
          "X-CSRF-Token": document.cookie
            .split("; ")
            .find((v) => v.startsWith("labquest_csrf="))
            .split("=")[1],
        },
      });
      const token = (await response.json()).access_token;
      return (
        await fetch("/api/v1/jobs/" + id, {
          headers: { Authorization: "Bearer " + token },
        })
      ).json();
    }, jobId);
    expect(JSON.stringify(studentJob)).not.toContain("-999 1000");
    expect(JSON.stringify(studentJob)).not.toContain("FACULTY_REFERENCE_ONLY");
    await student.goto("/progress");
    await student
      .getByLabel("Classroom", { exact: true })
      .selectOption(classroomId);
    if (process.env.E2E_EXECUTION_SUPPORTED !== "0")
      await expect(
        student.getByText("First program passed", { exact: true }),
      ).toBeVisible();
    else
      await expect(
        student.getByText("First program passed", { exact: true }),
      ).toHaveCount(0);
    await faculty.goto("/progress");
    await faculty
      .getByLabel("Classroom", { exact: true })
      .selectOption(classroomId);
    await expect(
      faculty.getByRole("heading", { name: "E2E Student " + suffix }),
    ).toBeVisible();
    await faculty.goto("/integrity");
    await faculty
      .getByLabel("Classroom", { exact: true })
      .selectOption(classroomId);
    await expect(
      faculty.getByRole("heading", { name: /E2E Student.*(completed|error)/ }),
    ).toBeVisible();
    await student.route("**/api/v1/classrooms", (route) =>
      route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({detail:"Temporary API outage for resilience check"})}),
    );
    await student.goto("/classrooms");
    await expect(student.getByText("Temporary API outage for resilience check")).toBeVisible();
    await student.unroute("**/api/v1/classrooms");
    await student.goto("/classrooms");
    await expect(student.getByRole("heading", {name:"E2E Lab " + suffix, exact:true})).toBeVisible();
    await student.goto("/admin");
    await expect(student).toHaveURL(/\/dashboard/);
    await student.setViewportSize({ width: 375, height: 812 });
    expect(
      await student.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await student
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    await expect(student).toHaveURL(/\/login/);
    await student.goto("/dashboard");
    await expect(student).toHaveURL(/\/login/);
    expect(errors).toEqual([]);
  } catch (error) {
    await faculty
      .screenshot({ path: "/tmp/labquest-faculty-failure.png", fullPage: true })
      .catch(() => {});
    throw error;
  } finally {
    await Promise.allSettled([
      adminContext.close(),
      facultyContext.close(),
      studentContext.close(),
    ]);
  }
});
