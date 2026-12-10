import { LOAD_FAILED } from "@/lib/tasks/types";
import type { ListResult } from "@/lib/tasks/types";

export function TaskList({ result }: { result: ListResult }) {
  if (!result.ok) {
    return <p role="alert">{LOAD_FAILED}</p>;
  }
  if (result.tasks.length === 0) {
    return <p>No tasks yet</p>;
  }
  return (
    <ol className="task-list">
      {result.tasks.map((task) => (
        <li key={task.id} className="task-item">
          <span className="task-title">{task.title}</span>
          {task.due_date ? (
            <time className="task-due" dateTime={task.due_date}>
              {task.due_date}
            </time>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
