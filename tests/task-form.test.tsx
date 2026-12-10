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

describe("browser-side validation", () => {
  it.each([
    ["empty", ""],
    ["whitespace-only", "   "],
    ["longer than 200 characters", "x".repeat(201)],
  ])("AC-001.4 %s title shows a message at the title field, keeps values, sends no POST", async (_n, value) => {
    const calls = stubApi(() => json({ id: "x", title: "x", due_date: null }, 201));
    await renderBoard();
    fill(value, "2027-01-15");
    submit();
    await waitFor(() => expect(title()).toHaveAttribute("aria-invalid", "true"));
    expect(title().getAttribute("aria-describedby")).toBeTruthy();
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

  it("AC-001.7 gives up after 5 seconds and shows the save failure", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      process.env.TASK_API_URL = "http://task-api.test";
      vi.stubGlobal(
        "fetch",
        vi.fn(
          (_url: unknown, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")));
            }),
        ),
      );
      await renderBoard();
      fill("Buy milk", "2027-01-15");
      submit();
      await vi.advanceTimersByTimeAsync(5100);
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(SAVE_FAILED));
      expect(title().value).toBe("Buy milk");
    } finally {
      vi.useRealTimers();
    }
  });
});
