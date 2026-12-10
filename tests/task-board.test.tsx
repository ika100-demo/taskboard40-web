import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TaskBoard } from "@/app/_components/task-board";
import { createTaskAction } from "@/app/actions";

vi.mock("@/app/actions", () => ({ createTaskAction: vi.fn() }));

const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";

function add(title: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: title } });
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

describe("TaskBoard", () => {
  it("appends a created task after the existing ones", async () => {
    vi.mocked(createTaskAction).mockResolvedValue({ ok: true, task: { id: "2", title: "New one", due_date: null } });
    render(<TaskBoard initial={{ ok: true, tasks: [{ id: "1", title: "Old one", due_date: null }] }} />);
    add("New one");
    await waitFor(() => expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2));
    expect(within(screen.getByRole("list")).getAllByRole("listitem")[1]).toHaveTextContent("New one");
  });

  it("replaces the empty text with the list after a create", async () => {
    vi.mocked(createTaskAction).mockResolvedValue({ ok: true, task: { id: "2", title: "First", due_date: null } });
    render(<TaskBoard initial={{ ok: true, tasks: [] }} />);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    add("First");
    await waitFor(() => expect(screen.getByRole("list")).toBeInTheDocument());
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it("keeps the load failure after a create and still confirms the save", async () => {
    vi.mocked(createTaskAction).mockResolvedValue({ ok: true, task: { id: "2", title: "Saved", due_date: null } });
    render(<TaskBoard initial={{ ok: false }} />);
    add("Saved");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent('Task "Saved" added.'));
    expect(screen.getByText(LOAD_FAILED)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
