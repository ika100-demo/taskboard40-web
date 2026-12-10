import { resolve } from "node:path";
import { vi } from "vitest";

// Loads a module by path relative to tests/ at run time. A module that does not exist yet gives an assertion
// failure in the test ("the module exists") instead of a transform error for the whole file.
export async function load<T = Record<string, unknown>>(path: string): Promise<T> {
  let mod: T | undefined;
  try {
    mod = (await import(/* @vite-ignore */ resolve(import.meta.dirname, "..", path))) as T;
  } catch {
    mod = undefined;
  }
  if (!mod) throw new Error(`module ${path} is missing`);
  return mod;
}

export const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";
export const SAVE_FAILED = "The task could not be saved. Please try again.";

export interface Call {
  url: string;
  method: string;
  body: unknown;
}

export type Responder = (call: Call) => Response | Promise<Response>;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

// Stubs globalThis.fetch and TASK_API_URL; returns the recorded calls.
export function stubApi(responder: Responder): Call[] {
  process.env.TASK_API_URL = "http://task-api.test";
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call: Call = {
        url: String(input instanceof Request ? input.url : input),
        method: (init?.method ?? "GET").toUpperCase(),
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      };
      calls.push(call);
      return responder(call);
    }),
  );
  return calls;
}
