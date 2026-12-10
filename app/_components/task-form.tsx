"use client";

import { useId, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";

import { createTaskAction } from "@/app/actions";
import { SAVE_FAILED } from "@/lib/tasks/types";
import type { FieldErrors, Task } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export type TaskFormProps = {
  onCreated(task: Task): void;
  action?: typeof createTaskAction;
};

export function TaskForm({ onCreated, action = createTaskAction }: TaskFormProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const dueId = `${uid}-due`;
  const hintId = `${uid}-title-hint`;
  const titleMsgId = `${uid}-title-msg`;
  const dueMsgId = `${uid}-due-msg`;

  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();

  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);

  function focusFirstInvalid(fields: FieldErrors) {
    if (fields.title) titleRef.current?.focus();
    else if (fields.due_date) dueRef.current?.focus();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setFormMessage("");
    setStatus("");

    const found = validateTask({ title, due_date: dueDate });
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstInvalid(found);
      return;
    }

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof action>>;
      try {
        result = await action({ title, due_date: dueDate || null });
      } catch {
        result = { ok: false, kind: "failed" };
      }
      if (result.ok) {
        onCreated(result.task);
        setTitle("");
        setDueDate("");
        setStatus(`Task "${result.task.title}" added.`);
        titleRef.current?.focus();
      } else if (result.kind === "invalid") {
        setErrors(result.fields);
        focusFirstInvalid(result.fields);
      } else {
        setFormMessage(SAVE_FAILED);
      }
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className="task-form">
      <div className="field">
        <label htmlFor={titleId}>Title</label>
        <input
          ref={titleRef}
          id={titleId}
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? `${hintId} ${titleMsgId}` : hintId}
        />
        <p id={hintId} className="field-hint">
          Required, up to 200 characters.
        </p>
        <p id={titleMsgId} className="field-message" data-field-message="title">
          {errors.title ?? ""}
        </p>
      </div>
      <div className="field">
        <label htmlFor={dueId}>Due date (optional)</label>
        <input
          ref={dueRef}
          id={dueId}
          name="due_date"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-invalid={errors.due_date ? true : undefined}
          aria-describedby={errors.due_date ? dueMsgId : undefined}
        />
        <p id={dueMsgId} className="field-message" data-field-message="due_date">
          {errors.due_date ?? ""}
        </p>
      </div>
      <div role="alert" className="field-message form-message">
        {formMessage}
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending} aria-disabled={pending}>
        {pending ? "Adding…" : "Add task"}
      </button>
      <p role="status" aria-live="polite" className="form-status">
        {status}
      </p>
    </form>
  );
}
