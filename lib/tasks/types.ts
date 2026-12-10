export interface Task {
  id: string;
  title: string;
  due_date: string | null;
}

export interface TaskInput {
  title: string;
  due_date: string | null;
}

export type FieldErrors = Partial<Record<"title" | "due_date", string>>;

export const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";
export const SAVE_FAILED = "The task could not be saved. Please try again.";

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };

export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; kind: "invalid"; fields: FieldErrors }
  | { ok: false; kind: "failed" };
