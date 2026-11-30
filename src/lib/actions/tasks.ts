"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireDirector, requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { readInt, readOptionalString, readString, readDate } from "@/lib/validation";

export interface TaskActionState { ok: boolean; message: string; }

/** Руководитель назначает задачу сотруднику (и при желании — животному). */
export async function createTaskAction(_previous: TaskActionState, formData: FormData): Promise<TaskActionState> {
  const actor = await requireDirector();
  const title = readString(formData, "title");
  if (title.length < 3) return { ok: false, message: "Введите название задачи" };
  const assigneeId = readInt(formData, "assigneeId");
  const animalId = readInt(formData, "animalId");
  const dueDate = readDate(formData, "dueDate");

  if (assigneeId) {
    const user = await prisma.user.findUnique({ where: { id: assigneeId }, select: { id: true } });
    if (!user) return { ok: false, message: "Исполнитель не найден" };
  }
  if (animalId) {
    const animal = await prisma.animal.findUnique({ where: { id: animalId }, select: { id: true } });
    if (!animal) return { ok: false, message: "Животное не найдено" };
  }

  const task = await prisma.task.create({
    data: {
      title,
      note: readOptionalString(formData, "note"),
      assigneeId: assigneeId ?? null,
      animalId: animalId ?? null,
      createdById: actor.id,
      dueDate,
    },
  });

  await writeAudit({ actor, action: "CREATE", entity: "Task", entityId: task.id, animalId, summary: `Назначена задача «${title}»` });
  revalidatePath("/tasks");
  revalidatePath("/");
  return { ok: true, message: "Задача назначена" };
}

const STATUSES = new Set(["OPEN", "IN_PROGRESS", "DONE"]);

/** Исполнитель меняет статус своей задачи; руководитель — любой. */
export async function setTaskStatusAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = readInt(formData, "id");
  const status = readString(formData, "status");
  if (!id || !STATUSES.has(status)) return;

  const task = await prisma.task.findUnique({ where: { id }, select: { id: true, assigneeId: true, title: true } });
  if (!task) return;
  if (user.role !== "DIRECTOR" && task.assigneeId !== user.id) return;

  await prisma.task.update({ where: { id }, data: { status } });
  await writeAudit({ actor: user, action: "UPDATE", entity: "Task", entityId: id, summary: `Задача «${task.title}» → ${status}` });
  revalidatePath("/tasks");
  revalidatePath("/");
}
