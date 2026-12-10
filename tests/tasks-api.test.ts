import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTask, listTasks } from "@/lib/tasks/api";

const fetchMock = vi.fn();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TASK_API_URL", "http://api/");
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("listTasks", () => {
  it("returns tasks in API order and calls the stripped URL", async () => {
    const tasks = [
      { id: "1", title: "a", due_date: null },
      { id: "2", title: "b", due_date: "2027-01-15" },
    ];
    fetchMock.mockResolvedValue(json(200, tasks));
    expect(await listTasks()).toEqual({ ok: true, tasks });
    expect(fetchMock.mock.calls[0][0]).toBe("http://api/tasks");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });

  it("accepts an empty list", async () => {
    fetchMock.mockResolvedValue(json(200, []));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });

  it.each([
    ["503", json(503, [])],
    ["non-array", json(200, { tasks: [] })],
    ["bad element", json(200, [{ id: 1, title: "a", due_date: null }])],
  ])("fails on %s", async (_n, res) => {
    fetchMock.mockResolvedValue(res);
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("fails on unparsable body", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 200 }));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("fails when fetch throws", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("fails on timeout", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("fails without a request when TASK_API_URL is unset", async () => {
    vi.stubEnv("TASK_API_URL", "");
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("createTask", () => {
  const input = { title: "Buy milk", due_date: "2027-01-15" };

  it("posts the exact body and returns the created task", async () => {
    const task = { id: "9", ...input };
    fetchMock.mockResolvedValue(json(201, task));
    expect(await createTask(input)).toEqual({ ok: true, task });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"title":"Buy milk","due_date":"2027-01-15"}');
  });

  it("sends due_date null when empty", async () => {
    fetchMock.mockResolvedValue(json(201, { id: "9", title: "x", due_date: null }));
    await createTask({ title: "x", due_date: null });
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBe('{"title":"x","due_date":null}');
  });

  it("maps 422 entries with array loc, keeping the first msg per field", async () => {
    fetchMock.mockResolvedValue(
      json(422, {
        detail: [
          { loc: ["body", "title"], msg: "too short" },
          { loc: ["body", "title"], msg: "second" },
          { loc: ["body", "due_date"], msg: "bad date" },
        ],
      }),
    );
    expect(await createTask(input)).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: "too short", due_date: "bad date" },
    });
  });

  it("maps a string loc by its last dotted segment", async () => {
    fetchMock.mockResolvedValue(json(422, { detail: [{ loc: "body.title", msg: "required" }] }));
    expect(await createTask(input)).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: "required" },
    });
  });

  it("treats a 422 naming an unknown field as failed", async () => {
    fetchMock.mockResolvedValue(json(422, { detail: [{ loc: ["body", "x"], msg: "no" }] }));
    expect(await createTask(input)).toEqual({ ok: false, kind: "failed" });
  });

  it("treats 503, network errors and timeouts as failed", async () => {
    fetchMock.mockResolvedValueOnce(json(503, {}));
    expect(await createTask(input)).toEqual({ ok: false, kind: "failed" });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await createTask(input)).toEqual({ ok: false, kind: "failed" });
    fetchMock.mockRejectedValueOnce(new DOMException("t", "TimeoutError"));
    expect(await createTask(input)).toEqual({ ok: false, kind: "failed" });
  });

  it("fails without a request when TASK_API_URL is unset", async () => {
    vi.stubEnv("TASK_API_URL", "");
    expect(await createTask(input)).toEqual({ ok: false, kind: "failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
