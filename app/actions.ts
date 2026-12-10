"use server";

import { createTask } from "@/lib/tasks/api";
import type { CreateResult, TaskInput } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export async function createTaskAction(input: TaskInput): Promise<CreateResult> {
  const fields = validateTask(input);
  if (Object.keys(fields).length > 0) {
    return { ok: false, kind: "invalid", fields };
  }
  return createTask({ title: input.title, due_date: input.due_date || null });
}
