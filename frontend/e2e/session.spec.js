import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
const baseURL = process.env.LABQUEST_BASE_URL || "http://localhost:8080";
async function signIn(page, email, password) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Welcome,|Administration/,
  );
}
async function provision(browser) {
  const context = await browser.newContext({ baseURL });
  try {
    const response = await context.request.post("/api/v1/auth/login", {
      data: {
        email: process.env.E2E_ADMIN_EMAIL,
        password: process.env.E2E_ADMIN_PASSWORD,
      },
    });
    expect(response.status()).toBe(200);
    const { access_token } = await response.json();
    const suffix = randomUUID(),
      password = `Test-only-${randomUUID()}!`;
    const faculty = `faculty-${suffix}@example.edu`,
      student = `student-${suffix}@example.edu`;
    for (const [email, role] of [
      [faculty, "faculty"],
      [student, "student"],
    ]) {
      const created = await context.request.post("/api/v1/admin/users", {
        headers: { Authorization: `Bearer ${access_token}` },
        data: { full_name: `Session ${role}`, email, password, role },
      });
      expect(created.status()).toBe(201);
    }
    return { faculty, student, password };
  } finally {
    await context.close();
  }
}
for (const broadcast of [true, false]) {
  test(`account switch across tabs fails closed (broadcast=${broadcast})`, async ({
    browser,
  }) => {
    test.skip(!process.env.E2E_ADMIN_PASSWORD, "Requires disposable E2E setup");
    const account = await provision(browser);
    const context = await browser.newContext({ baseURL });
    if (!broadcast)
      await context.addInitScript(() => {
        window.BroadcastChannel = undefined;
      });
    try {
      const first = await context.newPage(),
        second = await context.newPage();
      await signIn(first, account.faculty, account.password);
      await signIn(second, account.student, account.password);
      if (!broadcast) {
        // Never retry an old account's request using another account's credentials.
        let calls = 0;
        await first.route("**/api/v1/classrooms", async (route) => {
          calls++;
          await route.fulfill({
            status: 401,
            contentType: "application/json",
            body: '{"detail":"Expired access token"}',
          });
        });
        await first
          .getByRole("link", { name: "Classrooms", exact: true })
          .first()
          .click();
        await expect(first).toHaveURL(/\/login/);
        expect(calls).toBe(1);
      } else await expect(first).toHaveURL(/\/login/);
      await expect(first.getByRole("alert")).toContainText(
        "account changed in another tab",
      );
      await expect(second.getByRole("heading", { level: 1 })).toHaveText(
        "Welcome, Session student",
      );
    } finally {
      await context.close();
    }
  });
}
test("concurrent same-account refreshes stay authenticated", async ({
  browser,
}) => {
  test.skip(!process.env.E2E_ADMIN_PASSWORD, "Requires disposable E2E setup");
  const account = await provision(browser);
  const context = await browser.newContext({ baseURL });
  try {
    const first = await context.newPage(),
      second = await context.newPage();
    await signIn(first, account.faculty, account.password);
    await second.goto("/dashboard");
    await expect(second.getByRole("heading", { level: 1 })).toHaveText(
      "Welcome, Session faculty",
    );
    for (const page of [first, second]) {
      let expired = false;
      await page.route("**/api/v1/classrooms", async (route) => {
        if (!expired) {
          expired = true;
          await route.fulfill({
            status: 401,
            contentType: "application/json",
            body: '{"detail":"Expired access token"}',
          });
        } else await route.continue();
      });
    }
    await Promise.all(
      [first, second].map((page) =>
        page
          .getByRole("link", { name: "Classrooms", exact: true })
          .first()
          .click(),
      ),
    );
    for (const page of [first, second]) {
      await expect(
        page.getByRole("heading", { name: "No classrooms yet", exact: true }),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/classrooms$/);
      await expect(page.getByRole("alert")).toHaveCount(0);
    }
    await first.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(first).toHaveURL(/\/login/);
    await expect(second).toHaveURL(/\/login/);
    await expect(second.getByRole("alert")).toContainText("account changed in another tab");
  } finally {
    await context.close();
  }
});
