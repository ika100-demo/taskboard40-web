---
spec_id: 001-start-page-that-lists-tasks-and-creates
spec_hash: fbfc69669fee
---

# UX — 001 Start page that lists tasks and creates a task through the Task API

One screen: the start page `/` replaces the template's landing content (hero, feature grid, "Get started"). It holds
a create form and the task list. The spec has no stories, so the flows below follow the criteria.

## Flows

### F1 — See the tasks

1. The person opens `/`. The website's server reads `GET /tasks` (5 s timeout) before it sends the page. (AC-001.1, AC-001.2, AC-001.6)
2. The API returns tasks: the "Tasks" section lists each one in the order the API returned it. Each row shows the title and, when the task has one, its due date as `YYYY-MM-DD`. (AC-001.1)
3. The API returns `[]`: the "Tasks" section shows "No tasks yet". (AC-001.2)
4. The API cannot be reached, takes longer than 5 s, or answers with anything but 200 and a JSON array: the "Tasks" section shows "Tasks could not be loaded. Please try again later." in place of the list. The create form stays on the page. (AC-001.6)

### F2 — Create a task

1. The person types a title in "Title" and may pick a date in "Due date" (a native date input, value `YYYY-MM-DD`). (AC-001.3)
2. They press "Add task" (or Enter in a field).
3. The browser checks the title first. If it is empty, only whitespace, or longer than 200 characters, the message shows at the title field, both typed values stay, focus moves to "Title", and nothing goes to the server. (AC-001.4)
4. If the title is valid, the form sends to the website's own Server Action. The button shows "Adding…" and is disabled until the answer arrives. The website's server sends `POST /tasks` with `{"title": <as typed>, "due_date": <date value or null>}`. (AC-001.3)
5. The API answers 201: the returned task is added at the end of the list (if the list showed "No tasks yet", the list replaces that text). Both fields are cleared, focus goes back to "Title", and the status line reads `Task "<title>" added.` The page does not reload. (AC-001.3)
6. The API answers 422 with a `detail` entry whose `loc` ends in `title` or `due_date`: that entry's `msg` shows at the field it names. Both typed values stay and focus moves to the first field with a message. (AC-001.5)
7. Anything else (API unreachable, no answer within 5 s, 503, other statuses, a 422 that names neither field, a body that is not the expected JSON): the form shows "The task could not be saved. Please try again." above the button and keeps both typed values. (AC-001.7)
8. The person fixes the input or simply submits again. Any earlier message clears when the form is submitted. (AC-001.4, AC-001.5, AC-001.7)

## Screens

### S1 — Start page

- **Route:** `/` (`app/page.tsx`, a Server Component; the form is the only client part)
- **Purpose:** see every task and add a new one.
- **Reuses:** `RootLayout` with `SiteHeader`, `SiteFooter` and the skip link, unchanged; `<main id="main-content">`; the CSS tokens and classes in `app/globals.css` (`.section`, `.section-head`, `.section-title`, `.section-sub`, `.card` surface without the hover lift, `.btn .btn-primary`). New: a task form (client component) and a task list. New CSS: form fields (label, input, field message) and a `--danger` colour token for light and dark themes. `FeatureCard`, the icons and the hero are no longer used on this page.
- **Criteria:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7

Elements in order:

1. `h1` "Tasks" (page title, left-aligned, `.section-title` size), then the line "Add a task and see everything on the board." (`.section-sub`).
2. Section "New task" (`h2`), a card holding the form (`noValidate`, so the browser shows our messages, not its own popups):
   - "Title" label + text input (`name="title"`, no `maxLength`, so a title that is too long reaches our check and gets its message), hint under it: "Required, up to 200 characters." Field message slot under the hint.
   - "Due date (optional)" label + `<input type="date" name="due_date">`. Field message slot under it.
   - Form message slot (save failure), directly above the button.
   - Button "Add task" (`.btn .btn-primary`); while saving it reads "Adding…" and is disabled.
   - Status line (visually quiet, polite live region) for `Task "<title>" added.`
3. Section "Tasks" (`h2`), followed by exactly one of the following:
   - an ordered list (`<ol>`, the API's order) of rows: title (wraps, `overflow-wrap: anywhere`), and on the right (stacks below on narrow screens) the due date as `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` in muted text. A task without a due date shows only its title: no placeholder, no dash.
   - "No tasks yet"
   - "Tasks could not be loaded. Please try again later."

```
+------------------------------------------------------------+
| [T] taskboard40-web                 Health  Ready  Metrics |
+------------------------------------------------------------+
| Tasks                                                      |
| Add a task and see everything on the board.                |
|                                                            |
| New task                                                   |
| +--------------------------------------------------------+ |
| | Title                                                  | |
| | [______________________________________________]       | |
| | Required, up to 200 characters.                        | |
| | (field message)                                        | |
| | Due date (optional)                                    | |
| | [yyyy-mm-dd    ]                                       | |
| | (field message)                                        | |
| | (form message)                                         | |
| | [ Add task ]   (status: Task "Buy milk" added.)        | |
| +--------------------------------------------------------+ |
|                                                            |
| Tasks                                                      |
| +--------------------------------------------------------+ |
| | Buy milk                                   2027-01-15  | |
| |--------------------------------------------------------| |
| | Call the plumber                                       | |
| +--------------------------------------------------------+ |
+------------------------------------------------------------+
```

## States

### S1 — Start page, task list

| State | What the person sees |
|---|---|
| Loading | No separate loading screen: the server reads the tasks before it sends the page, and the browser shows its normal page load (5 s at most, set by the API timeout). |
| Empty | "No tasks yet" (plain paragraph in the list's place). (AC-001.2) |
| Error | "Tasks could not be loaded. Please try again later." in the list's place, with no list and no "No tasks yet". The form stays usable. (AC-001.6) |
| Success | The ordered list of tasks: title, plus the `YYYY-MM-DD` date when the task has one. (AC-001.1) |

### S1 — Start page, create form

| State | What the person sees |
|---|---|
| Empty (initial) | Empty "Title" and "Due date (optional)" fields, the hint "Required, up to 200 characters.", enabled "Add task" button, no messages. |
| Loading (saving) | Button reads "Adding…" and is disabled (`aria-disabled`, no double submit). Fields keep their values. |
| Error: title empty or only whitespace (browser check) | At the title field: "Enter a title." Values kept, nothing sent. (AC-001.4) |
| Error: title over 200 characters (browser check) | At the title field: "The title can be at most 200 characters." Values kept, nothing sent. (AC-001.4) |
| Error: API 422 naming `title` / `due_date` | The API's `msg`, shown word for word at the title / due date field (both when both are named). Values kept. (AC-001.5) |
| Error: save failed (anything else) | Above the button: "The task could not be saved. Please try again." Values kept, no field message. (AC-001.7) |
| Success | Fields cleared, messages cleared, the new task at the end of the list, status line: `Task "Buy milk" added.` (AC-001.3) |

If a task is created while the list shows the load-failure text, the status line still confirms the save and the
failure text stays: the page does not invent a list it could not read.

## Accessibility

- **Headings:** one `h1` "Tasks"; `h2` "New task" and `h2` "Tasks", each section `aria-labelledby` its heading. No skipped levels.
- **Landmarks:** the existing skip link "Skip to content" goes to `<main id="main-content">`; header and footer stay as they are.
- **Keyboard order:** skip link → brand → Health → Ready → Metrics → Title → Due date → Add task → (the list has no interactive elements) → footer. Enter in either field submits. No mouse-only actions.
- **Labels:** every input has a visible `<label for>`: "Title", "Due date (optional)". The hint is tied to the title with `aria-describedby`. The button text is "Add task" (while saving, "Adding…").
- **Field messages:** a field with a message gets `aria-invalid="true"` and its message id added to `aria-describedby`. Messages are text placed right under the field, so they never depend on colour; the red border and text (`--danger`) only add to them and meet 4.5:1 contrast in both themes. Without a message, `aria-invalid` is removed.
- **Focus after each action:**
  - browser check or API 422 fails → focus on the first field with a message (Title before Due date), which reads out its label and message;
  - save failure → focus stays on "Add task"; the form message is in a `role="alert"` container, so it is announced;
  - success → focus on the empty "Title" field, ready for the next task; the status line (`role="status"`, `aria-live="polite"`) announces `Task "<title>" added.`;
  - page load → no focus change (browser default).
- **List:** `<ol>` so screen readers announce the count and position; due dates use `<time dateTime>`. The empty and load-failure texts are plain paragraphs in the list's place. The load-failure text uses `role="alert"` only when the page renders it, with no live update.
- **Motion:** no new animation; the existing `prefers-reduced-motion` rules apply. The card hover lift is not used on the form or the list.
