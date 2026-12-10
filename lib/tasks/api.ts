import { logger } from "@/lib/logger";
import type { CreateResult, FieldErrors, ListResult, Task, TaskInput } from "./types";

const PATH = "/tasks";
const TIMEOUT_MS = 5000;

type Outcome = { status: number; body: unknown } | { error: "timeout" | "network" | "config" };

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    (v.due_date === null || typeof v.due_date === "string")
  );
}

async function request(method: "GET" | "POST", input?: TaskInput): Promise<Outcome> {
  const started = Date.now();
  const base = (process.env.TASK_API_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) {
    logger.warn("task api call failed", { method, path: PATH, error: "config", duration_ms: 0 });
    return { error: "config" };
  }
  const init: RequestInit = {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: "application/json" },
  };
  if (method === "POST" && input) {
    init.method = "POST";
    init.headers = { accept: "application/json", "content-type": "application/json" };
    init.body = JSON.stringify({ title: input.title, due_date: input.due_date });
  }
  try {
    const res = await fetch(`${base}${PATH}`, init);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    logger.info("task api call", {
      method,
      path: PATH,
      status: res.status,
      duration_ms: Date.now() - started,
    });
    return { status: res.status, body };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    const error = name === "TimeoutError" || name === "AbortError" ? "timeout" : "network";
    logger.warn("task api call failed", {
      method,
      path: PATH,
      error,
      duration_ms: Date.now() - started,
    });
    return { error };
  }
}

export async function listTasks(): Promise<ListResult> {
  try {
    const out = await request("GET");
    if ("error" in out || out.status !== 200) return { ok: false };
    if (!Array.isArray(out.body) || !out.body.every(isTask)) return { ok: false };
    const tasks = out.body.map((t) => ({ id: t.id, title: t.title, due_date: t.due_date }));
    return { ok: true, tasks };
  } catch {
    return { ok: false };
  }
}

function fieldName(loc: unknown): string | undefined {
  if (Array.isArray(loc)) {
    const last: unknown = loc[loc.length - 1];
    return typeof last === "string" ? last : undefined;
  }
  if (typeof loc === "string") return loc.split(".").pop();
  return undefined;
}

function fieldErrors(body: unknown): FieldErrors {
  const fields: FieldErrors = {};
  if (typeof body !== "object" || body === null) return fields;
  const detail = (body as Record<string, unknown>).detail;
  if (!Array.isArray(detail)) return fields;
  for (const entry of detail) {
    if (typeof entry !== "object" || entry === null) continue;
    const e = entry as Record<string, unknown>;
    const name = fieldName(e.loc);
    if ((name === "title" || name === "due_date") && typeof e.msg === "string") {
      if (fields[name] === undefined) fields[name] = e.msg;
    }
  }
  return fields;
}

export async function createTask(input: TaskInput): Promise<CreateResult> {
  try {
    const out = await request("POST", input);
    if ("error" in out) return { ok: false, kind: "failed" };
    if (out.status === 201 && isTask(out.body)) {
      const { id, title, due_date } = out.body;
      return { ok: true, task: { id, title, due_date } };
    }
    if (out.status === 422) {
      const fields = fieldErrors(out.body);
      if (Object.keys(fields).length > 0) return { ok: false, kind: "invalid", fields };
    }
    return { ok: false, kind: "failed" };
  } catch {
    return { ok: false, kind: "failed" };
  }
}
