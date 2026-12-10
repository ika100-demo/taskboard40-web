import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

// Read-only, so it runs in every environment. A smoke test that creates or changes data also carries
// @writes in its title (or { tag: "@writes" }) and then runs only in dev (#474).

test("the root page loads at the base URL @smoke", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("AC-001.1 AC-001.2 AC-001.6 the start page shows the form and a list, an empty text or a load failure @smoke", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add task" })).toBeVisible();
  // Scoped to the "Tasks" section (region named by its h2), so the header's nav list cannot match.
  const tasks = page.getByRole("region", { name: "Tasks" });
  const outcome = tasks
    .getByRole("list")
    .or(tasks.getByText("No tasks yet"))
    .or(tasks.getByText("Tasks could not be loaded. Please try again later."));
  await expect(outcome.first()).toBeVisible();
});

test("AC-001.3 a created task appears in the list without a reload @smoke @writes", async ({ page }) => {
  const title = `smoke-${randomUUID()}`;
  await page.goto("/");
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  await page.getByLabel("Due date (optional)").fill("2027-01-15");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("");
  // The task is stored: a fresh load of the page still lists it.
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("2027-01-15");
});
