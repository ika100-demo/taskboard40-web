import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { json, load, LOAD_FAILED, stubApi } from "./support/tasks";

async function renderPage() {
  const mod = await load<{ default: () => Promise<React.ReactElement> }>("../app/page");
  render(await mod.default());
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

describe("start page lists tasks", () => {
  it("AC-001.1 lists every task in API order with title and YYYY-MM-DD, no date when null", async () => {
    const calls = stubApi(() =>
      json([
        { id: "b", title: "Second by API", due_date: "2027-01-15" },
        { id: "a", title: "First alphabetically", due_date: null },
        { id: "c", title: "Third", due_date: "2026-12-31" },
      ]),
    );
    await renderPage();
    expect(calls.some((c) => c.method === "GET" && c.url === "http://task-api.test/tasks")).toBe(true);
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Second by API");
    expect(items[0]).toHaveTextContent("2027-01-15");
    expect(items[1]).toHaveTextContent("First alphabetically");
    expect(items[1].textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(items[1].querySelector("time")).toBeNull();
    expect(items[2]).toHaveTextContent("Third");
    expect(items[2]).toHaveTextContent("2026-12-31");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it("AC-001.2 shows 'No tasks yet' when the API answers []", async () => {
    stubApi(() => json([]));
    await renderPage();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

describe("start page when tasks cannot be loaded", () => {
  const expectLoadFailure = () => {
    expect(screen.getByText(LOAD_FAILED)).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  };

  it("AC-001.6 shows the load failure when the API is unreachable", async () => {
    stubApi(() => {
      throw new TypeError("fetch failed");
    });
    await renderPage();
    expectLoadFailure();
  });

  it("AC-001.6 shows the load failure on 503", async () => {
    stubApi(() => json({ detail: "storage unavailable" }, 503));
    await renderPage();
    expectLoadFailure();
  });

  it("AC-001.6 shows the load failure when the body is not a JSON array", async () => {
    stubApi(() => json({ tasks: [] }));
    await renderPage();
    expectLoadFailure();
  });

  it("AC-001.6 shows the load failure when the body is not JSON", async () => {
    stubApi(() => new Response("<html>oops</html>", { status: 200 }));
    await renderPage();
    expectLoadFailure();
  });

  it("AC-001.6 shows the load failure when TASK_API_URL is unset", async () => {
    stubApi(() => json([]));
    delete process.env.TASK_API_URL;
    await renderPage();
    expectLoadFailure();
  });

  it("AC-001.6 gives up after 5 seconds without an answer", async () => {
    vi.useFakeTimers();
    try {
      stubApi(
        () =>
          new Promise<Response>(() => {
            /* never answers */
          }),
      );
      // Honour the abort signal the way real fetch does.
      const fetchStub = vi.fn(
        (_url: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")));
          }),
      );
      process.env.TASK_API_URL = "http://task-api.test";
      vi.stubGlobal("fetch", fetchStub);
      const mod = await load<{ default: () => Promise<React.ReactElement> }>("../app/page");
      const pending = mod.default();
      await vi.advanceTimersByTimeAsync(5100);
      render(await pending);
      expect(fetchStub).toHaveBeenCalled();
      expect(screen.getByText(LOAD_FAILED)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
