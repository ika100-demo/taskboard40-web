---
spec_id: 001-start-page-that-lists-tasks-and-creates
title: Start page that lists tasks and creates a task through the Task API
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard40-gitops:001-persistent-tasks-in-postgres-with-a-web
---

# 001 — Start page that lists tasks and creates a task through the Task API

## Problem

The Task API keeps tasks in memory only, so every restart, redeploy or new image pin in dev wipes all tasks, and the API cannot run more than one instance without each holding different tasks. The website is still an empty template, so people who are not API clients have no way to see or record tasks at all. Keeping tasks in a Postgres database and giving the website a page to list and create them turns taskboard40 into a system people can actually use.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-a-web` in `ika100-demo/taskboard40-gitops` for `taskboard40-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks exist, when a person opens the website's start page, then it shows a list of all tasks in creation order, each with its title and its due date as `YYYY-MM-DD` (or no date when it has none); given no task exists, the page shows the text "No tasks yet".
- **AC-001.5** Given a person is on the start page, when they enter the title "Buy milk" and the due date 2027-01-15 in the create form and submit it, then the task appears in the page's list without the person reloading the page, the form is cleared, and `GET /tasks` on the Task API returns the task with `title` "Buy milk" and `due_date` "2027-01-15". The due date field may be left empty, which creates a task with `due_date` null.
- **AC-001.6** Given a person is on the start page, when they submit the create form with an empty or whitespace-only title or a title longer than 200 characters, then the form shows a message at the title field, keeps the typed values, and no task is created.
- **AC-001.7** Given the Task API is unreachable or answers with an error, when a person opens the start page, then the page shows "Tasks could not be loaded. Please try again later." instead of the list; and when they submit the create form, the form shows "The task could not be saved. Please try again." and keeps the typed values.

### Contract

Base URL inside the environment: `http://taskboard40-api` (the website reads it from `TASK_API_URL`). No
authentication. All bodies are JSON (`Content-Type: application/json`).

**`POST /tasks`** (provider taskboard40-api, consumer taskboard40-web)

- Request: `{"title": string, "due_date": "YYYY-MM-DD" | null}`; `due_date` may be omitted (means null); unknown extra
  fields are ignored.
- `201`: `{"id": string (UUID, server-generated), "title": string (as sent), "due_date": "YYYY-MM-DD" | null}`.
- `422`: validation failure, FastAPI's standard body (see Errors); no task is stored.
- `503`: `{"detail": "storage unavailable"}` when the database is unreachable; no task is stored.

**`GET /tasks`**

- `200`: a bare JSON array of task objects (same fields as the 201 body) in creation order, no paging, `[]` when empty.
- `503`: `{"detail": "storage unavailable"}` when the database is unreachable.

**Probes of taskboard40-api:** `GET /health` 200 while the process runs, regardless of the database; `GET /ready` 200
when the database answers, else 503.

No events.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard40-api
    consumers: [taskboard40-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard40-api
    consumers: [taskboard40-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard40-api
    consumers: [taskboard40-web]
```

Rules no tool checks:

- `title` must contain at least one non-whitespace character; a whitespace-only title answers 422 with `loc` ending in
  `title` (`type: value_error`). The title is stored as sent, without trimming.
- `due_date` is a calendar date `YYYY-MM-DD` or null; any other value (such as "15.01.2027" or "2027-02-30") answers 422
  with `loc` ending in `due_date`. Past dates are accepted. The website sends the date input's value (`YYYY-MM-DD`) or
  null for an empty input.

### Errors

`service-python` provider:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "The task could not be saved. Please try again."}
  shown: {taskboard40-web: provider}
```

- `422` from `POST /tasks`: the website shows the `msg` of each `detail` entry at the field its `loc` ends in (`title`
  or `due_date`) and keeps the typed values. A 422 naming no known field is treated as unlisted.
- `503 {"detail": "storage unavailable"}` is listed for both endpoints; the website treats it like an unlisted
  response.
- Unlisted responses (any other status, a body that is not the documented JSON, a connection error, a timeout): on
  `POST /tasks` the form shows "The task could not be saved. Please try again." and keeps the typed values; on
  `GET /tasks` the start page shows "Tasks could not be loaded. Please try again later." in place of the list. The
  website logs status and duration, never the request body.

### Timeouts

- website -> `GET /tasks`: 5 s per request, no retry; on timeout or connection error the page shows the load-failure
  text.
- website -> `POST /tasks`: 5 s per request, never retried (a retry could create the task twice); on timeout or
  connection error the form shows the save-failure text and keeps the values.
- Task API -> Postgres: connect timeout 2 s, statement timeout 3 s, so that the API answers 503 `storage unavailable`
  within 5 s and before the website gives up. A pool connection that fails is discarded; the next request reconnects,
  so no restart is needed after an outage.
- Task API `/ready`: checks the database with a 1 s timeout; 503 when the check fails. `/health` never touches the
  database (spec A5: no restart loop during an outage).

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-with-a-web.json`, from plan `001-persistent-tasks-in-postgres-with-a-web` at `ika100-demo/taskboard40-gitops@cebd433`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the provider's message at the field; responses the contract does not list: show "The task could not be saved. Please try again.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `TASK_API_URL=http://taskboard40-api`

### Notes for this repo

The start page replaces the template's landing content. The page reads tasks on the server and creates through a
Server Action or route handler of the website (spec A2: the browser talks only to the website). `TASK_API_URL` is
read on the server only (never `NEXT_PUBLIC_*`); document it in docs/env-vars.md. Smoke: a read-only check that `/`
loads, and a `@writes` check that creates a `smoke-<uuid>` task (dev only).

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API at `TASK_API_URL` answers `GET /tasks` with tasks, when a person opens the start page `/`, then the page lists every task in the order the API returned it (creation order), each with its `title` and its `due_date` as `YYYY-MM-DD`, and no date for a task whose `due_date` is null (system AC-001.4)
- **AC-001.2** Given the Task API answers `GET /tasks` with `[]`, when a person opens `/`, then the page shows the text "No tasks yet" (system AC-001.4)
- **AC-001.3** Given a person is on `/`, when they enter the title "Buy milk" and the due date 2027-01-15 in the form's date input and submit, then the website's server (never the browser) sends `POST /tasks` with `{"title": "Buy milk", "due_date": "2027-01-15"}` to the Task API, the returned task appears in the page's list without a page reload, and the form is cleared; with the date input left empty it sends `due_date` null (system AC-001.5)
- **AC-001.4** Given a person is on `/`, when they submit the form with an empty or whitespace-only title or a title longer than 200 characters, then a message is shown at the title field, the typed values stay in the form, and no `POST /tasks` is sent (system AC-001.6)
- **AC-001.5** Given the Task API answers `POST /tasks` with 422 and a `detail` entry whose `loc` ends in `title` (or `due_date`), when the person submitted the form, then that entry's `msg` is shown at the title (or due date) field and the typed values stay in the form (system AC-001.6)
- **AC-001.6** Given the Task API is unreachable, does not answer within 5 seconds, or answers `GET /tasks` with anything but 200 and a JSON array, when a person opens `/`, then the page shows "Tasks could not be loaded. Please try again later." in place of the list (system AC-001.7)
- **AC-001.7** Given the Task API is unreachable, does not answer within 5 seconds, or answers `POST /tasks` with anything but 201 or a 422 naming `title` or `due_date` (such as 503), when a person submits the form, then the form shows "The task could not be saved. Please try again." and keeps the typed values (system AC-001.7)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-10 created from the system plan, with its criteria (spec 147)
- 2026-12-10 approved
- 2026-12-10 building
- 2026-12-10 done
