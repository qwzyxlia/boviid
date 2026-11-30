import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, Badge } from "@/components/ui";
import { CreateTaskForm } from "@/components/CreateTaskForm";
import { setTaskStatusAction } from "@/lib/actions/tasks";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = { OPEN: "Открыта", IN_PROGRESS: "В работе", DONE: "Готово" };
const STATUS_TONES: Record<string, "amber" | "blue" | "green"> = { OPEN: "amber", IN_PROGRESS: "blue", DONE: "green" };

export default async function TasksPage() {
  const user = await requireUser();
  const [tasks, users, animals] = await Promise.all([
    prisma.task.findMany({ orderBy: [{ status: "asc" }, { dueDate: "asc" }, { id: "desc" }], include: { animal: { select: { inventoryNo: true, name: true } }, assignee: { select: { fullName: true } }, createdBy: { select: { fullName: true } } } }),
    user.role === "DIRECTOR" ? prisma.user.findMany({ where: { isActive: true }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true, role: true } }) : Promise.resolve([]),
    user.role === "DIRECTOR" ? prisma.animal.findMany({ where: { status: "ACTIVE" }, orderBy: { inventoryNo: "asc" }, take: 500, select: { id: true, inventoryNo: true, name: true } }) : Promise.resolve([]),
  ]);

  const mine = tasks.filter((t) => t.assigneeId === user.id || user.role === "DIRECTOR");

  return (
    <div className="space-y-5">
      <div><p className="eyebrow">Задачи</p><h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Назначенные задачи</h1><p className="mt-1 max-w-2xl text-sm text-muted">Руководитель назначает задачи сотрудникам; исполнитель меняет статус. Каждое изменение пишется в аудит.</p></div>

      {user.role === "DIRECTOR" && <Card><CardHeader title="Назначить задачу" /><div className="p-5"><CreateTaskForm users={users} animals={animals} /></div></Card>}

      <Card><CardHeader title="Список" subtitle={`${mine.length}`} />
        <ul className="divide-y divide-line/70">{mine.length ? mine.map((task) => (
          <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">{task.title}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {task.assignee?.fullName ? `исполнитель: ${task.assignee.fullName}` : "исполнитель не выбран"}
                {task.createdBy ? ` · от ${task.createdBy.fullName}` : ""}
                {task.animal ? <> · <Link href={`/animals/${task.animal.inventoryNo}`} className="text-brand-700 hover:underline">№ {task.animal.inventoryNo} {task.animal.name ?? ""}</Link></> : ""}
                {task.dueDate ? ` · срок ${formatDate(task.dueDate)}` : ""}
              </p>
            </div>
            <form action={setTaskStatusAction} className="flex items-center gap-2">
              <input type="hidden" name="id" value={task.id} />
              <Badge tone={STATUS_TONES[task.status] ?? "amber"}>{STATUS_LABELS[task.status] ?? task.status}</Badge>
              <select name="status" defaultValue={task.status} className="input-base h-8 w-36 text-[11px]">
                <option value="OPEN">Открыта</option><option value="IN_PROGRESS">В работе</option><option value="DONE">Готово</option>
              </select>
              <button className="btn-secondary h-8 px-3 text-[11px]" type="submit">Обновить</button>
            </form>
          </li>
        )) : <li className="px-5 py-4 text-[12px] text-muted">Задач нет.</li>}</ul>
      </Card>
    </div>
  );
}
