# Verification — 001 Start page that lists tasks and creates a task through the Task API

**Result:** pass
**Commit:** 359062f · **Base:** 6322e97 · **Trace:** 7/7 criteria named by tests

Second review cycle. Since the first cycle (a37c869), two commits changed only tests: 86e3023 tightened AC-001.4 and 359062f scoped the smoke list check. No production code changed.

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-page.test.tsx::AC-001.1 lists every task in API order…`, `tests/task-list.test.tsx::AC-001.1 lists tasks in order…`, `e2e/smoke.spec.ts::AC-001.1 AC-001.2 AC-001.6 … @smoke` | `app/page.tsx:7`, `lib/tasks/api.ts:64-74`, `app/_components/task-list.tsx:11-23` | the API order is kept (the fixture is not alphabetical), the date shows as `YYYY-MM-DD`, and a task with a null `due_date` has no `<time>` and no date text. The GET goes to `TASK_API_URL/tasks` |
| AC-001.2 | met | `tests/task-page.test.tsx::AC-001.2 shows 'No tasks yet'…`, `tests/task-list.test.tsx::AC-001.2 shows the empty text` | `app/_components/task-list.tsx:8-10` | asserts the text and that no list is shown |
| AC-001.3 | met | `tests/task-form.test.tsx::AC-001.3` (4 tests), `e2e/smoke.spec.ts::AC-001.3 … @smoke @writes` | `app/_components/task-form.tsx:53-65`, `app/actions.ts:1-13`, `lib/tasks/api.ts:31-37`, `app/_components/task-board.tsx:26` | the POST body is exactly `{"title":"Buy milk","due_date":"2027-01-15"}`, and an empty date sends `due_date: null`. The new task is appended after the existing one, the fields are cleared and no extra GET is sent. The POST is sent through the `"use server"` action. The client form contains no `fetch` and no `TASK_API_URL` |
| AC-001.4 | met | `tests/task-form.test.tsx::AC-001.4 %s title shows a message at the title field…` (empty, whitespace-only, 201 chars), `::AC-001.4 a title of exactly 200 characters is accepted` | `lib/tasks/validate.ts:2-3,11-18`, `app/_components/task-form.tsx:46-51,86-94`, `app/actions.ts:8-11` | fixed since the first cycle (it was TEST LOOSER). Among the elements the title's `aria-describedby` points to, the test now requires one whose text is exactly "Enter a title." or "The title can be at most 200 characters.", and that element must carry `data-field-message="title"` (`task-form.tsx:92`). The hint "Required, up to 200 characters." can no longer satisfy the check. The test also asserts `aria-invalid`, that the typed values are kept and that no POST is sent |
| AC-001.5 | met | `tests/task-form.test.tsx::AC-001.5 shows the msg of a 422 at the title field…`, `::AC-001.5 … at the due date field…` | `lib/tasks/api.ts:76-99,109-112`, `app/_components/task-form.tsx:66-68,92-94,108-110` | the exact `msg` is shown and only the named field gets `aria-invalid`. The typed values are kept and no save-failure text appears. The test finds the msg anywhere on the page, but the `aria-invalid` check ties it to the named field |
| AC-001.6 | met | `tests/task-page.test.tsx::AC-001.6` (6 tests: unreachable, 503, non-array, non-JSON, unset URL, 5 s timeout), `tests/task-list.test.tsx::AC-001.6 …` | `lib/tasks/api.ts:21-28,51-61,64-74`, `app/_components/task-list.tsx:5-7` | the load-failure text is shown, with no list and no empty text. The timeout test checks that the request was aborted after at least 4.5 s |
| AC-001.7 | met | `tests/task-form.test.tsx::AC-001.7 %s shows the save failure…` (503, 500, 200, 422 with an unknown field, network error), `::AC-001.7 gives up after 5 seconds…` | `lib/tasks/api.ts:101-117`, `app/_components/task-form.tsx:57-58,69-71,112-114` | the `role="alert"` element holds the exact text, the typed values are kept and no task is added |

## Non-goals

The spec lists no non-goals. The header, footer and navigation are unchanged: neither `app/_components/site-header.tsx` nor the layout is in the diff. The template's `feature-card.tsx`/`icons.tsx` stay in place, as `design.md` decides. ✔

## Deviations from the plan

- `tests/task-page.test.tsx` and `tests/support/tasks.ts` are in no task's `files`. They are acceptance tests and their helper from the red commits, which the acceptance phase owns. Acceptable.
- `tests/feature-card-icons.test.tsx` is in no task's `files`. It adds coverage for template components the page no longer imports. Acceptable.
- `contract/…json`, `docs/backlog.md` and the spec documents were written by the spec and plan tooling. Acceptable.
- `e2e/smoke.spec.ts` (359062f): the only change is narrowing the locator to the "Tasks" region. It makes the check stricter. Acceptable.
- Every task has `done: true`, and `plan.md` records the merge of t5 into t6. ✔
- `ux.md` S1 says the form is the only client part, but `TaskBoard` is also a client component. `design.md` (Decisions) records and explains this departure. Acceptable.
- `ux.md` screens and states: S1 has every element and every list state. ✔

## Contract

Matches `design.md`: `types.ts`, `validate.ts`, and `api.ts` (`cache: "no-store"`, `AbortSignal.timeout(5000)`, no retry, `loc` mapping, logs without bodies), plus `createTaskAction` and the component signatures. `TASK_API_URL` is read only on the server and is documented in `docs/env-vars.md`. ✔

## Tightened acceptance tests

| File | Reason | Asserts the criterion as written |
|---|---|---|
| `tests/task-form.test.tsx` (AC-001.4 cases) | the old check accepted any non-empty `aria-describedby` element, so the always-present hint satisfied it. The test now requires the exact title message text ("Enter a title." / "The title can be at most 200 characters.") in the element marked `data-field-message="title"` | yes: it asserts a message at the title field, the typed values kept and no `POST /tasks` |

## Smoke findings

None. The first cycle's finding is resolved. `e2e/smoke.spec.ts` now scopes the list, empty-text and load-failure locators to `getByRole("region", { name: "Tasks" })`, which is the section labelled by `h2#tasks-title` (`app/_components/task-board.tsx:29`). The header's `nav-list` can no longer match.

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
