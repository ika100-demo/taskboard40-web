// Project-owned: wires the contract check (tests/contract.test.ts) to the task form (spec 110).
import { createElement } from "react";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";

import { TaskForm } from "@/app/_components/task-form";
import type { ContractAdapter, FieldErrors } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validate";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body) => validateTask(body) as FieldErrors,
  showResponse: async (_endpoint, response) => {
    const previousUrl = process.env.TASK_API_URL;
    process.env.TASK_API_URL = "http://task-api.test";
    const fetchStub = vi.fn(
      async () => new Response(JSON.stringify(response.body), { status: response.status }),
    );
    vi.stubGlobal("fetch", fetchStub);
    try {
      render(createElement(TaskForm, { onCreated: () => {} }));
      fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => expect(fetchStub).toHaveBeenCalled());
      await waitFor(() => expect(screen.getByRole("button")).not.toBeDisabled());

      const fields: FieldErrors = {};
      for (const name of ["title", "due_date"]) {
        const text = document.querySelector(`[data-field-message="${name}"]`)?.textContent?.trim();
        if (text) fields[name] = text;
      }
      const form = screen.getByRole("alert").textContent?.trim();
      return form ? { fields, form } : { fields };
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      if (previousUrl === undefined) delete process.env.TASK_API_URL;
      else process.env.TASK_API_URL = previousUrl;
    }
  },
};
