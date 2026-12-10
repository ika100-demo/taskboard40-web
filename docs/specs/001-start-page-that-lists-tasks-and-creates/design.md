# Design — 001 Start page that lists tasks and creates a task through the Task API

## Decisions

- **The website's server talks to the Task API through one module, `lib/tasks/api.ts`.** Both the page (read) and the Server Action (create) use it. It reads `TASK_API_URL` on every call (never `NEXT_PUBLIC_*`), sets a 5 s `AbortSignal.timeout` per request, never retries, and turns every answer into a tagged result. No exception leaves it, so callers only branch on `ok`. (AC-001.1, AC-001.3, AC-001.6, AC-001.7)
- **Create goes through a Server Action (`app/actions.ts`), not a route handler.** It is the App Router default, it needs no public URL of our own, and the browser still talks only to the website (spec note A2). The action takes a plain object (`{ title, due_date }`), not `FormData`. (AC-001.3)
- **The form uses controlled inputs and an `onSubmit` handler that calls the action inside `startTransition`, not `<form action={…}>`.** React 19 resets an uncontrolled form after a form action, and that would drop the typed values that AC-001.4, AC-001.5 and AC-001.7 require us to keep.
- **One validation function, `lib/tasks/validate.ts`, is shared by the browser form, the Server Action (as a second check) and the contract adapter.** Titles are counted in code points (`[...title].length`), the same way the Python provider counts them. Plain `.length` would count an emoji as 2. (AC-001.4)
- **The list lives in client state.** `TaskBoard` is a client component. It gets the list the server read and appends each task the action returns, so the new task appears without a reload and without a second `GET /tasks` (AC-001.3). This departs from ux.md S1 ("the form is the only client part"): a Server Component list cannot receive the created task without a refetch. `TaskList` stays a plain presentational component with no directive.
- **`app/page.tsx` is `export const dynamic = "force-dynamic"`.** Without it `next build` would prerender `/` against no API and serve that snapshot.
- **`/api/ready` stays independent of the Task API.** A Task API outage is a state the page shows (AC-001.6). It is not a reason to take the website out of the Service.
- **No ADR.** Every choice above is local to this feature and follows App Router defaults.
- **Template files stay.** `app/_components/feature-card.tsx`, `app/_components/icons.tsx` and the hero CSS are skeleton files. The page no longer imports them, but they are left in place so `/platform:update` does not bring them back.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `ListResult`, `CreateResult`, `CreateTaskState`, the two fixed failure texts | new |
| `lib/tasks/validate.ts` | `validateTask(fields): FieldErrors`, pure, no imports from Next | new |
| `lib/tasks/api.ts` | `listTasks()` and `createTask(input)`: fetch with timeout, map responses, structured logs | new |
| `app/actions.ts` | `"use server"` `createTaskAction(input)` | new |
| `app/_components/task-list.tsx` | renders one of: `<ol>` of tasks / "No tasks yet" / load-failure text | new |
| `app/_components/task-form.tsx` | `"use client"` form: browser check, pending state, field and form messages, focus, status line | new |
| `app/_components/task-board.tsx` | `"use client"` holds `tasks` state, renders the "New task" and "Tasks" sections | new |
| `app/page.tsx` | async Server Component: `await listTasks()`, renders h1, sub line, `TaskBoard` | changed (replaces template content) |
| `app/globals.css` | `--danger` token (light/dark), form field and task list styles | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskForm` | changed |
| `docs/env-vars.md` | documents `TASK_API_URL` | changed |

## Contract

### Upstream (binding, from the system plan; summarised)

`GET {TASK_API_URL}/tasks` returns `200 Task[]`. `POST {TASK_API_URL}/tasks` with `{"title": string, "due_date": "YYYY-MM-DD" | null}` returns `201 Task`, `422 {"detail": [{"loc": (string|number)[], "msg": string, "type": string}]}`, or `503 {"detail": "storage unavailable"}`. A `Task` is `{"id": string, "title": string, "due_date": "YYYY-MM-DD" | null}`.

### `lib/tasks/types.ts`

```ts
export interface Task { id: string; title: string; due_date: string | null }
export interface TaskInput { title: string; due_date: string | null }
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;

export const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";
export const SAVE_FAILED = "The task could not be saved. Please try again.";

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; kind: "invalid"; fields: FieldErrors }   // 422 naming title and/or due_date
  | { ok: false; kind: "failed" };                         // everything else
```

### `lib/tasks/validate.ts`

```ts
export const TITLE_MAX = 200;
export const TITLE_REQUIRED = "Enter a title.";
export const TITLE_TOO_LONG = "The title can be at most 200 characters.";
export function validateTask(fields: { title?: unknown; due_date?: unknown }): FieldErrors;
```

- `title` that is missing, not a string, or blank after `trim()` (this covers `""`) gives `{ title: TITLE_REQUIRED }`.
- `[...title].length > 200` gives `{ title: TITLE_TOO_LONG }`. 200 is valid.
- `due_date` is not checked in the browser. The native date input only yields `""` or `YYYY-MM-DD`, and a 422 from the API covers anything else (AC-001.5).
- Valid input gives `{}`. The title is never trimmed or changed. It is sent as typed.

### `lib/tasks/api.ts`

```ts
export async function listTasks(): Promise<ListResult>;
export async function createTask(input: TaskInput): Promise<CreateResult>;
```

- Base URL: `process.env.TASK_API_URL`, with any trailing `/` stripped. If it is unset or empty, the call fails at once: `{ ok: false }`, or `{ ok: false, kind: "failed" }` for create. It is logged as `error: "config"`.
- Each request uses `fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } })`. POST adds `method: "POST"`, `content-type: application/json` and `body: JSON.stringify({ title, due_date })`. Retries: none.
- `listTasks`:
  - Success needs status 200, a body that parses as JSON and is an array, and every element is `{ id: string, title: string, due_date: string | null }`. It returns `{ ok: true, tasks }` in the API's order.
  - Anything else (other status, unparsable or non-array body, a bad element, network error, timeout) returns `{ ok: false }`. (AC-001.1, AC-001.2, AC-001.6)
- `createTask`:
  - `201` with a valid `Task` body returns `{ ok: true, task }`.
  - `422` with a `detail` array is mapped entry by entry. The field name comes from `loc`: if `loc` is an array, use its last element; if `loc` is a string, use its last dotted segment. (The contract check feeds `loc: "title"`.) The entry counts only if that name is `title` or `due_date` and `msg` is a string. The first `msg` per field is kept.
  - If at least one field was found, it returns `{ ok: false, kind: "invalid", fields }`. (AC-001.5)
  - Everything else returns `{ ok: false, kind: "failed" }`: a 422 naming no known field, 503, any other status, a bad body, a network error, a timeout. (AC-001.7)
- Logging goes through `@/lib/logger`, one line per request: `logger.info("task api call", { method, path: "/tasks", status, duration_ms })`. A request that got no response is logged as `logger.warn("task api call failed", { method, path: "/tasks", error: "timeout" | "network" | "config", duration_ms })`. Request and response bodies are never logged.

### `app/actions.ts`

```ts
"use server";
export async function createTaskAction(input: TaskInput): Promise<CreateResult>;
```

- It runs `validateTask(input)` first. If that returns errors, it returns `{ ok: false, kind: "invalid", fields }` and sends no request. Otherwise it returns `createTask({ title: input.title, due_date: input.due_date || null })`.
- It never throws. It does not call `revalidatePath`, because the board appends the task itself.

### Components

```ts
// app/_components/task-list.tsx (no directive)
export function TaskList(props: { result: ListResult }): JSX.Element;
// app/_components/task-form.tsx
"use client";
export function TaskForm(props: { onCreated(task: Task): void; action?: typeof createTaskAction }): JSX.Element;
// app/_components/task-board.tsx
"use client";
export function TaskBoard(props: { initial: ListResult }): JSX.Element;
```

- `TaskForm.action` defaults to `createTaskAction`. Tests may inject their own. They may instead stub `globalThis.fetch` and set `TASK_API_URL`, because the default action runs in jsdom as a plain async function.
- **Accessible names that tests query.** ux.md is binding for all text:
  - headings: `h1` "Tasks", `h2` "New task", `h2` "Tasks"; regions labelled by those `h2`s
  - textbox "Title" (`name="title"`), date input "Due date (optional)" (`name="due_date"`, `type="date"`)
  - button "Add task" ("Adding…" while pending)
  - field messages: text under each field, linked by `aria-describedby`, with `aria-invalid="true"`
  - form message: `role="alert"` containing `SAVE_FAILED`
  - status line: `role="status"` with `Task "<title>" added.`
  - list: `<ol>` of `<li>` holding the title and, when the task has a date, `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>`
  - empty text "No tasks yet"; load failure: `LOAD_FAILED`, rendered with `role="alert"`
- **`TaskForm` on submit:**
  1. `preventDefault`, clear all messages
  2. run `validateTask`; on errors, show them and focus the first field with a message (Title before Due date)
  3. otherwise, while pending, call `action({ title, due_date: dueDate || null })`
  4. `ok` → call `onCreated(task)`, clear both fields, focus Title, set the status line
  5. `invalid` → show the field messages, keep the values, focus the first invalid field
  6. `failed` → show `SAVE_FAILED` in the alert, keep the values; focus stays on the button
- **`TaskBoard`:** when `initial.ok`, it holds `tasks` and appends on `onCreated`. When `!initial.ok`, it keeps showing `LOAD_FAILED` after a create. Only the status line confirms the save.

### Contract check wiring (`tests/contract/adapter.ts`)

- `base` returns `{ title: "Buy milk", due_date: null }`.
- `validate` calls `validateTask(body)`.
- `showResponse`:
  1. Stub `globalThis.fetch` so the next call resolves to `new Response(JSON.stringify(body), { status })`, and set `TASK_API_URL`.
  2. Render `<TaskForm onCreated={() => {}} />`, type a valid title, submit, and wait for the action to settle.
  3. Read back `fields.title` / `fields.due_date` from the field message elements, and `form` from the `role="alert"` text. Return them, leaving out empty ones.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `TASK_API_URL` | _(unset: the page shows the load-failure text and creating fails)_ | Base URL of the Task API, read on the server only. Set to `http://taskboard40-api` by the gitops repo. |

No gitops change: the system plan already wires `TASK_API_URL` for this component.
