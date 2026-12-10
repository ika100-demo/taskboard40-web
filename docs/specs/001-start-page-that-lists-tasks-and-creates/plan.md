---
spec_id: 001-start-page-that-lists-tasks-and-creates
shape: web-nextjs
spec_hash: fbfc69669fee
summary: Start page that reads tasks from the Task API on the server and creates tasks through a Server Action
tasks:
- id: t1
  title: Shared task validation (title required, non-blank, at most 200 code points)
  files: [lib/tasks/validate.ts, tests/tasks-validate.test.ts]
  covers: [AC-001.4]
  parallel_safe: true
  depends_on: []
  done: true
- id: t2
  title: Task API client with 5 s timeout, response mapping and structured logs
  files: [lib/tasks/types.ts, lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7]
  parallel_safe: true
  depends_on: []
  done: true
- id: t3
  title: createTaskAction Server Action
  files: [app/actions.ts, tests/actions.test.ts]
  covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.7]
  parallel_safe: true
  depends_on: [t1, t2]
  done: true
- id: t4
  title: TaskList component (list, empty text, load-failure text)
  files: [app/_components/task-list.tsx, tests/task-list.test.tsx]
  covers: [AC-001.1, AC-001.2, AC-001.6]
  parallel_safe: true
  depends_on: [t2]
  done: true
- id: t6
  title: TaskBoard, start page and styles; update page tests, e2e and smoke tests
  files: [app/_components/task-board.tsx, app/page.tsx, app/globals.css, tests/page.test.tsx, tests/task-board.test.tsx, e2e/home.spec.ts,
    e2e/smoke.spec.ts, app/_components/task-form.tsx, tests/task-form.test.tsx, tests/contract/adapter.ts]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7]
  parallel_safe: true
  depends_on: [t2, t4, t1, t3]
  done: true
---

# Plan — 001 Start page that lists tasks and creates a task through the Task API

See [design.md](design.md) for the contract of every module. [ux.md](ux.md) is binding for all text, structure, states and accessibility.

Levels: t1, t2 → t3, t4 → t5 → t6.

## t1 — Shared task validation

**Files:** lib/tasks/validate.ts, tests/tasks-validate.test.ts
**Covers:** AC-001.4
**Goal:** one pure function, used by the form, the Server Action and the contract check, that decides whether a title may be sent.

**Implementation notes:**
- Export `TITLE_MAX`, `TITLE_REQUIRED` ("Enter a title."), `TITLE_TOO_LONG` ("The title can be at most 200 characters.") and `validateTask(fields)` exactly as in design.md.
- `validateTask` returns `{ title: TITLE_REQUIRED }` when `title` is missing, not a string, or blank after `trim()`. It returns `{ title: TITLE_TOO_LONG }` when `[...title].length > 200`. Otherwise it returns `{}`.
- Declare the `FieldErrors` type locally (`Partial<Record<"title" | "due_date", string>>`) so this task does not depend on t2. t2's `types.ts` declares the same shape.
- Do not import Next or React.
- Unit tests: empty string, spaces only, `"x"`, 200 and 201 characters, a 200-emoji title (valid), missing title.

**Done when:** `validateTask` unit tests pass, and the acceptance tests for AC-001.4 that call validation directly pass.

## t2 — Task API client

**Files:** lib/tasks/types.ts, lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7
**Goal:** the only code that talks to the Task API. It returns tagged results for every upstream answer, including timeouts and network errors.

**Implementation notes:**
- `types.ts`: `Task`, `TaskInput`, `FieldErrors`, `ListResult`, `CreateResult`, `LOAD_FAILED`, `SAVE_FAILED`, as in design.md.
- `listTasks()` and `createTask(input)` read `process.env.TASK_API_URL` on each call and strip any trailing `/`. If the variable is unset, the call fails without a request.
- Every request uses `fetch` with `cache: "no-store"` and `signal: AbortSignal.timeout(5000)`. Never retry.
- Validate every task element of a 200 or 201 body. A wrong shape counts as failure.
- Map a 422: read `loc` (array → last element; string → last dotted segment) and take the first `msg` per field, for `title` or `due_date` only. No known field means `failed`.
- Log one line per call with method, path, status or error kind, and `duration_ms`. Never log a body.
- Do not use the `server-only` package. It is not installed and would break the Vitest imports.
- Add `TASK_API_URL` to `docs/env-vars.md` under Core, using the row from design.md.
- Unit tests stub `globalThis.fetch`. Cover:
  - list: 200 array, `[]`, 503, non-array, a bad element, fetch throwing, an `AbortError`/`TimeoutError`, unset env
  - create: 201, 422 with `title` (array `loc`) and with `due_date`, 422 with string `loc`, 422 with an unknown field, 503
  - the POST body is exactly `{"title":"Buy milk","due_date":"2027-01-15"}`, and `due_date: null` when empty

**Done when:** the unit tests pass, and the acceptance tests that drive `lib/tasks/api.ts` for the covered criteria pass.

## t3 — createTaskAction Server Action

**Files:** app/actions.ts, tests/actions.test.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** the browser's only path to creating a task. It keeps the Task API on the server.

**Implementation notes:**
- Put `"use server"` at the top. Export `createTaskAction(input: TaskInput): Promise<CreateResult>`.
- Run `validateTask` first. If it finds errors, return `invalid` and do not call `createTask`. This is the second check behind the browser's.
- Otherwise call `createTask({ title: input.title, due_date: input.due_date || null })`. Send the title untrimmed.
- Never throw and never call `revalidatePath`.
- Unit tests mock `@/lib/tasks/api`. Cover: invalid input sends nothing, valid input is passed through, an empty date becomes `null`.

**Done when:** the unit tests pass, and the acceptance tests for AC-001.3 and AC-001.4 that call the action pass.

## t4 — TaskList component

**Files:** app/_components/task-list.tsx, tests/task-list.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.6
**Goal:** render the "Tasks" section body for each list state.

**Implementation notes:**
- `TaskList({ result }: { result: ListResult })`, with no `"use client"` directive. It must render on both the server and the client.
- `ok` with tasks renders an `<ol>` in the given order. Each `<li>` shows the title and, when `due_date` is set, `<time dateTime={d}>{d}</time>`. A task without a date shows only its title: no placeholder, no dash.
- `ok` with `[]` renders `<p>No tasks yet</p>`.
- `!ok` renders `<p role="alert">{LOAD_FAILED}</p>`, with no list and no empty text.
- Use the class names that t6 styles: `task-list`, `task-item`, `task-title`, `task-due`.

**Done when:** the unit tests and the TaskList-level acceptance tests for AC-001.1, AC-001.2 and AC-001.6 pass.

## t6 — TaskBoard, start page and styles

**Files:** app/_components/task-board.tsx, app/page.tsx, app/globals.css, tests/page.test.tsx, tests/task-board.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/_components/task-form.tsx, tests/task-form.test.tsx, tests/contract/adapter.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7
**Goal:** replace the template landing page with the task page from ux.md S1, with the list updating in place after a create.

**Implementation notes:**
- `TaskBoard({ initial })`, `"use client"`. It renders the section "New task" (`h2`, a `.card` without the hover lift, holding `TaskForm`) and the section "Tasks" (`h2`, `TaskList`), each `aria-labelledby` its heading.
- State: `tasks`, seeded from `initial` and appended in `onCreated`. When `!initial.ok`, it keeps passing `{ ok: false }` to `TaskList`.
- `app/page.tsx`:
  - `export const dynamic = "force-dynamic"`
  - an async default export that does `const initial = await listTasks()`
  - renders `<main id="main-content">` with `h1` "Tasks" (`.section-title`), the sub line "Add a task and see everything on the board." (`.section-sub`), and `<TaskBoard initial={initial} />`
  - drops the hero, `FeatureCard` and icon imports, but leaves those files in place
- `globals.css`:
  - a `--danger` token for light and dark, at least 4.5:1 contrast on `--surface`
  - field styles (label, input, hint, field message, `[aria-invalid="true"]` border)
  - a no-lift card modifier
  - list rows: title with `overflow-wrap: anywhere`, the date on the right in `--muted`, stacking below it under 40rem
- Rewrite `tests/page.test.tsx` for the new page: mock `@/lib/tasks/api`, render `await HomePage()`, and keep the main-landmark and single-`h1` checks. Add `tests/task-board.test.tsx`: appending after a create, and load failure kept after a create.
- Update `e2e/home.spec.ts`:
  - the heading becomes `h1` "Tasks"
  - replace the "Check health" link test with a `request.get("/api/health")` check
  - keep the 404 and phone-width tests
  - locally `TASK_API_URL` is unset, so the page shows the load-failure text, which is still a valid render
- `e2e/smoke.spec.ts`:
  - keep the read-only `@smoke` test, now asserting `h1` "Tasks" and that one of list / "No tasks yet" / load-failure text is shown
  - add a `@smoke @writes` test that creates `smoke-<uuid>` (no due date) and expects it in the list without a reload

**Done when:** `devbox run ci` passes (coverage ≥ 80% on `app/**`), and the page-level acceptance tests for AC-001.1, AC-001.2, AC-001.3 and AC-001.6 pass.

**Merged from t5 — TaskForm client component and contract adapter wiring** (t5's form-level acceptance tests render TaskBoard (t6's file) so they can only pass once t6 lands; the split was a plan mistake):

**Files:** app/_components/task-form.tsx, tests/task-form.test.tsx, tests/contract/adapter.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** the "New task" form with every state from ux.md, and the contract check wired to it.

**Implementation notes:**
- `"use client"`. Signature: `TaskForm({ onCreated, action = createTaskAction })`.
- Inputs are controlled, the form has `noValidate`, and submit runs through `onSubmit` with `preventDefault`. Do not use `<form action>`, because React would reset the fields.
- Elements:
  - "Title": `name="title"`, no `maxLength`, hint "Required, up to 200 characters." linked by `aria-describedby`
  - "Due date (optional)": `type="date"`, `name="due_date"`
  - a field message slot under each field
  - a `role="alert"` form message above the button
  - button "Add task"
  - a `role="status"` `aria-live="polite"` status line
- On submit:
  1. Clear all messages and run `validateTask`. On errors, show them, set `aria-invalid` and `aria-describedby`, focus the first invalid field, and stop.
  2. Otherwise call `action` inside `useTransition`. While pending, the button reads "Adding…" with `disabled` and `aria-disabled`.
  3. `ok`: call `onCreated(task)`, clear the fields, focus Title, and set the status line to `Task "<title>" added.`
  4. `invalid`: show the API `msg` word for word at its field(s), keep the values, focus the first invalid field.
  5. `failed`: show `SAVE_FAILED` in the alert and keep the values.
- Wire `tests/contract/adapter.ts` as design.md describes: `base`, `validate` via `validateTask`, `showResponse` rendering `TaskForm` with `fetch` stubbed and `TASK_API_URL` set.
- Unit tests use a stub `action` prop for each result kind, plus the pending state and focus.

**Done when:** `tests/contract.test.ts` passes (10 cases: 6 validation, 3 response, 1 unlisted), and the form-level acceptance tests for AC-001.3, AC-001.4, AC-001.5 and AC-001.7 pass.

