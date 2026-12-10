"use client";

import { useState } from "react";

import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";
import type { ListResult, Task } from "@/lib/tasks/types";

export type TaskBoardProps = { initial: ListResult };

export function TaskBoard({ initial }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initial.ok ? initial.tasks : []);

  // A page that could not read the list does not invent one after a create.
  const result: ListResult = initial.ok ? { ok: true, tasks } : { ok: false };

  return (
    <>
      <section className="section" aria-labelledby="new-task-title">
        <div className="section-head">
          <h2 id="new-task-title" className="section-title">
            New task
          </h2>
        </div>
        <div className="card card-static">
          <TaskForm onCreated={(task) => setTasks((current) => [...current, task])} />
        </div>
      </section>
      <section className="section" aria-labelledby="tasks-title">
        <div className="section-head">
          <h2 id="tasks-title" className="section-title">
            Tasks
          </h2>
        </div>
        <TaskList result={result} />
      </section>
    </>
  );
}
