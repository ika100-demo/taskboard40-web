import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TaskList } from "@/app/_components/task-list";
import { LOAD_FAILED } from "@/lib/tasks/types";

describe("TaskList", () => {
  it("AC-001.1 lists tasks in order with dates only when set", () => {
    const { container } = render(
      <TaskList
        result={{
          ok: true,
          tasks: [
            { id: "1", title: "B first", due_date: "2026-01-02" },
            { id: "2", title: "A second", due_date: null },
          ],
        }}
      />,
    );
    const items = container.querySelectorAll("li.task-item");
    expect(items).toHaveLength(2);
    expect(items[0].querySelector(".task-title")?.textContent).toBe("B first");
    expect(items[0].querySelector("time")?.textContent).toBe("2026-01-02");
    expect(items[1].querySelector(".task-title")?.textContent).toBe("A second");
    expect(items[1].querySelector("time")).toBeNull();
    expect(items[1].textContent).toBe("A second");
  });

  it("AC-001.2 shows the empty text", () => {
    render(<TaskList result={{ ok: true, tasks: [] }} />);
    expect(screen.getByText("No tasks yet")).toBeTruthy();
  });

  it("AC-001.6 shows the load error instead of the list", () => {
    const { container } = render(<TaskList result={{ ok: false }} />);
    expect(screen.getByRole("alert").textContent).toBe(LOAD_FAILED);
    expect(container.querySelector("ol")).toBeNull();
    expect(screen.queryByText("No tasks yet")).toBeNull();
  });
});
