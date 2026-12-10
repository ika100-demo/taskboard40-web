import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";
import { listTasks } from "@/lib/tasks/api";

vi.mock("@/lib/tasks/api", () => ({ listTasks: vi.fn(), createTask: vi.fn() }));

async function renderPage() {
  render(await HomePage());
}

describe("HomePage", () => {
  beforeEach(() => {
    vi.mocked(listTasks).mockResolvedValue({ ok: true, tasks: [{ id: "1", title: "Buy milk", due_date: null }] });
  });

  it("owns the main landmark the skip link targets", async () => {
    await renderPage();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("renders the Tasks heading and sub line", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
    expect(screen.getByText("Add a task and see everything on the board.")).toBeInTheDocument();
  });

  it("keeps a single level-1 heading and ordered sections", async () => {
    await renderPage();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["New task", "Tasks"]);
  });

  it("shows the form and the loaded tasks", async () => {
    await renderPage();
    expect(screen.getByRole("textbox", { name: "Title" })).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Buy milk");
  });

  it("keeps the form when the tasks cannot be loaded", async () => {
    vi.mocked(listTasks).mockResolvedValue({ ok: false });
    await renderPage();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
  });
});
