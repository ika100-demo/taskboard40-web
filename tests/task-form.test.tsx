import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { json, load, SAVE_FAILED, stubApi, type Call } from "./support/tasks";

type BoardProps = { initial: { ok: true; tasks: unknown[] } | { ok: false } };

async function renderBoard(tasks: unknown[] = []) {
  const mod = await load<{ TaskBoard: (p: BoardProps) => React.ReactElement }>("../app/_components/task-board");
  const Board = mod.TaskBoard;
  render(<Board initial={{ ok: true, tasks }} />);
}

const title = () => screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
const due = () => screen.getByLabelText("Due date (optional)") as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add task" }));

function fill(t: string, d = "") {
  fireEvent.change(title(), { target: { value: t } });
  if (d) fireEvent.change(due(), { target: { value: d } });
}

const posts = (calls: Call[]) => calls.filter((c) => c.method === "POST");

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

describe("create a task", () => {
  it("AC-001.3 posts title and due_date from the server and shows the returned task, then clears the form", async () => {
    const calls = stubApi((c) =>
      c.method === "POST" ? json({ id: "n1", title: "Buy milk", due_date: "2027-01-15" }, 201) : json([]),
    );
    await renderBoard([{ id: "o", title: "Old task", due_date: null }]);
    fill("Buy milk", "2027-01-15");
    submit();
    await waitFor(() => expect(screen.getByText("Buy milk")).toBeInTheDocument());
    expect(posts(calls)).toHaveLength(1);
    expect(posts(calls)[0].url).toBe("http://task-api.test/tasks");
    expect(posts(calls)[0].body).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Old task");
    expect(items[1]).toHaveTextContent("Buy milk");
    expect(items[1]).toHaveTextContent("2027-01-15");
    expect(title().value).toBe("");
    expect(due().value).toBe("");
  });

  it("AC-001.3 sends due_date null when the date input is empty", async () => {
    const calls = stubApi(() => json({ id: "n2", title: "No date", due_date: null }, 201));
    await renderBoard();
    fill("No date");
    submit();
    await waitFor(() => expect(screen.getByText("No date")).toBeInTheDocument());
    expect(posts(calls)[0].body).toEqual({ title: "No date", due_date: null });
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it("AC-001.3 replaces 'No tasks yet' by the new task without another GET", async () => {
    const calls = stubApi(() => json({ id: "n3", title: "First", due_date: null }, 201));
    await renderBoard();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    fill("First");
    submit();
    await waitFor(() => expect(screen.getByRole("list")).toBeInTheDocument());
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(0);
  });
});

describe("the browser never talks to the Task API", () => {
  const source = (path: string) => {
    try {
      return readFileSync(resolve(process.cwd(), path), "utf8");
    } catch {
      return "";
    }
  };

  it("AC-001.3 the create goes through the 'use server' createTaskAction, not a fetch in the form", () => {
    const actions = source("app/actions.ts");
    expect(actions.trimStart()).toMatch(/^(["'])use server\1/);
    expect(actions).toMatch(/export\s+(async\s+)?function\s+createTaskAction|export\s+const\s+createTaskAction/);

    const form = source("app/_components/task-form.tsx");
    expect(form).toMatch(/^\s*(["'])use client\1/);
    expect(form).toMatch(/import\s*\{[^}]*\bcreateTaskAction\b[^}]*\}\s*from\s*["'](@\/app\/actions|\.\.\/actions)["']/);
    expect(form).not.toMatch(/\bfetch\s*\(/);
    expect(form).not.toContain("TASK_API_URL");
    expect(form).not.toMatch(/lib\/tasks\/api/);
  });
});

describe("browser-side validation", () => {
  it.each([
    ["empty", "", "Enter a title."],
    ["whitespace-only", "   ", "Enter a title."],
    ["longer than 200 characters", "x".repeat(201), "The title can be at most 200 characters."],
  ])("AC-001.4 %s title shows a message at the title field, keeps values, sends no POST", async (_n, value, text) => {
    const calls = stubApi(() => json({ id: "x", title: "x", due_date: null }, 201));
    await renderBoard();
    fill(value, "2027-01-15");
    submit();
    await waitFor(() => expect(title()).toHaveAttribute("aria-invalid", "true"));
    const describedBy = title().getAttribute("aria-describedby") ?? "";
    expect(describedBy).not.toBe("");
    const message = describedBy
      .split(/\s+/)
      .map((id) => document.getElementById(id))
      .find((el) => el?.textContent?.trim() === text);
    expect(message).toBeTruthy();
    expect(message).toHaveAttribute("data-field-message", "title");
    expect(title().value).toBe(value);
    expect(due().value).toBe("2027-01-15");
    expect(posts(calls)).toHaveLength(0);
  });

  it("AC-001.4 a title of exactly 200 characters is accepted", async () => {
    const t = "x".repeat(200);
    const calls = stubApi(() => json({ id: "x", title: t, due_date: null }, 201));
    await renderBoard();
    fill(t);
    submit();
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(title()).not.toHaveAttribute("aria-invalid", "true");
  });
});

describe("API answers to the create", () => {
  it("AC-001.5 shows the msg of a 422 at the title field and keeps the values", async () => {
    stubApi(() =>
      json({ detail: [{ loc: ["body", "title"], msg: "Value error, title must not be blank", type: "value_error" }] }, 422),
    );
    await renderBoard();
    fill("Buy milk", "2027-01-15");
    submit();
    await waitFor(() => expect(screen.getByText("Value error, title must not be blank")).toBeInTheDocument());
    expect(title()).toHaveAttribute("aria-invalid", "true");
    expect(title().value).toBe("Buy milk");
    expect(due().value).toBe("2027-01-15");
    expect(screen.queryByText(SAVE_FAILED)).not.toBeInTheDocument();
  });

  it("AC-001.5 shows the msg of a 422 at the due date field and keeps the values", async () => {
    stubApi(() =>
      json({ detail: [{ loc: ["body", "due_date"], msg: "Input should be a valid date", type: "date_parsing" }] }, 422),
    );
    await renderBoard();
    fill("Buy milk", "2027-01-15");
    submit();
    await waitFor(() => expect(screen.getByText("Input should be a valid date")).toBeInTheDocument());
    expect(due()).toHaveAttribute("aria-invalid", "true");
    expect(title()).not.toHaveAttribute("aria-invalid", "true");
    expect(title().value).toBe("Buy milk");
    expect(due().value).toBe("2027-01-15");
  });

  it.each([
    ["503", () => json({ detail: "storage unavailable" }, 503)],
    ["500", () => json({ detail: "boom" }, 500)],
    ["200 instead of 201", () => json({ id: "x", title: "Buy milk", due_date: null }, 200)],
    ["422 naming no known field", () => json({ detail: [{ loc: ["body", "other"], msg: "nope", type: "x" }] }, 422)],
    [
      "network error",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("AC-001.7 %s shows the save failure and keeps the values", async (_n, responder) => {
    stubApi(responder);
    await renderBoard();
    fill("Buy milk", "2027-01-15");
    submit();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(SAVE_FAILED));
    expect(title().value).toBe("Buy milk");
    expect(due().value).toBe("2027-01-15");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it(
    "AC-001.7 gives up after 5 seconds and shows the save failure",
    async () => {
      // Real timers: the native AbortSignal.timeout is not driven by fake timers.
      let signal: AbortSignal | null | undefined;
      process.env.TASK_API_URL = "http://task-api.test";
      vi.stubGlobal(
        "fetch",
        vi.fn(
          (_url: unknown, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              signal = init?.signal;
              init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")));
            }),
        ),
      );
      await renderBoard();
      fill("Buy milk", "2027-01-15");
      const started = Date.now();
      submit();
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(SAVE_FAILED), { timeout: 8000 });
      expect(signal).toBeInstanceOf(AbortSignal);
      expect(signal?.aborted).toBe(true);
      expect(Date.now() - started).toBeGreaterThanOrEqual(4500);
      expect(title().value).toBe("Buy milk");
    },
    15_000,
  );
});
