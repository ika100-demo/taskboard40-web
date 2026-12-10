import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/tasks/api", () => ({ createTask: vi.fn() }));

import { createTaskAction } from "@/app/actions";
import { createTask } from "@/lib/tasks/api";

const mocked = vi.mocked(createTask);

describe("createTaskAction", () => {
  beforeEach(() => {
    mocked.mockReset();
  });

  it.each(["", "   ", "x".repeat(201)])("sends nothing for invalid title %#", async (title) => {
    const result = await createTaskAction({ title, due_date: null });
    expect(result).toMatchObject({ ok: false, kind: "invalid" });
    expect(mocked).not.toHaveBeenCalled();
  });

  it("passes valid input through", async () => {
    const task = { id: "1", title: "Buy milk", due_date: "2027-01-15" };
    mocked.mockResolvedValue({ ok: true, task });
    const result = await createTaskAction({ title: "Buy milk", due_date: "2027-01-15" });
    expect(mocked).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2027-01-15" });
    expect(result).toEqual({ ok: true, task });
  });

  it("turns an empty date into null", async () => {
    mocked.mockResolvedValue({ ok: false, kind: "failed" });
    const result = await createTaskAction({ title: "Buy milk", due_date: "" });
    expect(mocked).toHaveBeenCalledWith({ title: "Buy milk", due_date: null });
    expect(result).toEqual({ ok: false, kind: "failed" });
  });
});
