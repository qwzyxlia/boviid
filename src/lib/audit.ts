import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth/session";
import { recomputeAnimalHealth } from "./health";

/**
 * Снимок скалярных полей записи для журнала аудита. Связи и служебные
 * объекты Prisma отбрасываются, даты переводятся в ISO-строки — такой JSON
 * можно безопасно хранить в SQLite и показывать руководителю.
 */
export function snapshotRecord(record: Record<string, unknown> | null | undefined) {
  if (!record) return null;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value instanceof Date) result[key] = value.toISOString();
    else if (value === null || typeof value !== "object") result[key] = value;
  }
  return result;
}

export interface AuditInput {
  actor: Pick<CurrentUser, "id" | "fullName" | "role">;
  action: string;
  entity: string;
  entityId?: number | null;
  animalId?: number | null;
  summary: string;
  before?: unknown;
  after?: unknown;
}

type AuditClient = Prisma.TransactionClient | typeof prisma;

export async function writeAudit(input: AuditInput, client: AuditClient = prisma) {
  return client.auditLog.create({
    data: {
      actorId: input.actor.id,
      actorName: input.actor.fullName,
      actorRole: input.actor.role,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      animalId: input.animalId ?? null,
      summary: input.summary,
      beforeJson: input.before === undefined ? null : JSON.stringify(input.before),
      afterJson: input.after === undefined ? null : JSON.stringify(input.after),
    },
  });
}

/** Только эти сущности можно откатить из журнала (животных не удаляем). */
const REVERTABLE = new Set([
  "Insemination",
  "Calving",
  "MilkTest",
  "MedicalRecord",
  "VetEvent",
  "Movement",
  "Disposal",
]);

function delegateFor(entity: string) {
  // Приводим к any осознанно: набор делегатов различается по типу, но
  // операции update/delete/create у них одинаковые по форме.
  const map: Record<string, unknown> = {
    Insemination: prisma.insemination,
    Calving: prisma.calving,
    MilkTest: prisma.milkTest,
    MedicalRecord: prisma.medicalRecord,
    VetEvent: prisma.vetEvent,
    Movement: prisma.movement,
    Disposal: prisma.disposal,
  };
  return map[entity] as
    | {
        update: (args: { where: { id: number }; data: Record<string, unknown> }) => Promise<unknown>;
        delete: (args: { where: { id: number } }) => Promise<unknown>;
        create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
      }
    | undefined;
}

function withoutMetadata(snapshot: Record<string, unknown>) {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...data } = snapshot;
  return data;
}

/**
 * Отмена ошибочной записи руководителем.
 *
 * CREATE → удаляем созданную строку.
 * UPDATE → восстанавливаем снимок «до».
 * DELETE → создаём строку заново по снимку «до».
 *
 * Сама отмена тоже пишется в аудит, поэтому история не переписывается.
 */
export async function revertAuditEntry(logId: number, actor: CurrentUser) {
  return prisma.$transaction(async (tx) => {
    const log = await tx.auditLog.findUnique({ where: { id: logId } });
    if (!log) throw new Error("Запись журнала не найдена");
    if (log.revertedAt) throw new Error("Эта запись уже отменена");
    if (!REVERTABLE.has(log.entity) || !log.entityId) {
      throw new Error("Для этой сущности отмена недоступна");
    }

    const delegate = delegateFor(log.entity);
    if (!delegate) throw new Error("Неизвестная сущность");

    const before = log.beforeJson ? (JSON.parse(log.beforeJson) as Record<string, unknown>) : null;
    const after = log.afterJson ? (JSON.parse(log.afterJson) as Record<string, unknown>) : null;

    if (log.action === "CREATE") {
      await delegate.delete({ where: { id: log.entityId } });
    } else if (log.action === "UPDATE") {
      if (!before) throw new Error("Нет снимка «до» для отмены");
      await delegate.update({ where: { id: log.entityId }, data: withoutMetadata(before) });
    } else if (log.action === "DELETE") {
      if (!before) throw new Error("Нет снимка «до» для восстановления");
      await delegate.create({ data: before });
    } else {
      throw new Error("Это действие нельзя отменить");
    }

    await tx.auditLog.update({
      where: { id: log.id },
      data: { revertedAt: new Date(), revertedById: actor.id },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: "REVERT",
        entity: log.entity,
        entityId: log.entityId,
        animalId: log.animalId,
        summary: `Отменена запись: ${log.summary}`,
        beforeJson: log.afterJson,
        afterJson: before ? JSON.stringify(before) : null,
      },
    });

    if (log.animalId && ["MedicalRecord", "Movement", "Disposal"].includes(log.entity)) {
      await recomputeAnimalHealth(log.animalId, tx);
    }

    return { entity: log.entity, entityId: log.entityId, animalId: log.animalId };
  });
}
