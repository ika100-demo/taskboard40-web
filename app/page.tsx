import { TaskBoard } from "./_components/task-board";
import { listTasks } from "@/lib/tasks/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initial = await listTasks();
  return (
    <main id="main-content">
      <div className="section-head page-head">
        <h1 className="section-title">Tasks</h1>
        <p className="section-sub">Add a task and see everything on the board.</p>
      </div>
      <TaskBoard initial={initial} />
    </main>
  );
}
