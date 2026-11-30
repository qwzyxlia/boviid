import { prisma } from "@/lib/prisma";
import { canSee, type Role, type Section } from "@/lib/roles";

export interface AuditFeedItem {
  id: number;
  action: string;
  entity: string;
  entityId: number | null;
  animalId: number | null;
  animalInventoryNo: number | null;
  animalName: string | null;
  actorName: string;
  actorRole: string;
  summary: string;
  createdAt: Date;
  revertedAt: Date | null;
}

export interface AuditQuery {
  action?: string;
  entity?: string;
  page?: string;
}

/** Лента изменений для руководителя. Хранит и отменённые записи. */
export async function getAuditFeed(query: AuditQuery = {}) {
  const pageSize = 30;
  const page = Math.max(1, Number(query.page ?? "1") || 1);
  const where = {
    ...(query.action ? { action: query.action } : {}),
    ...(query.entity ? { entity: query.entity } : {}),
  };

  const [total, rows, actions, entities] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        animal: { select: { inventoryNo: true, name: true } },
      },
    }),
    prisma.auditLog.groupBy({ by: ["action"], _count: true }),
    prisma.auditLog.groupBy({ by: ["entity"], _count: true }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    items: rows.map(
      (row): AuditFeedItem => ({
        id: row.id,
        action: row.action,
        entity: row.entity,
        entityId: row.entityId,
        animalId: row.animalId,
        animalInventoryNo: row.animal?.inventoryNo ?? null,
        animalName: row.animal?.name ?? null,
        actorName: row.actorName,
        actorRole: row.actorRole,
        summary: row.summary,
        createdAt: row.createdAt,
        revertedAt: row.revertedAt,
      }),
    ),
    total,
    page: Math.min(page, totalPages),
    totalPages,
    pageSize,
    actions: Object.fromEntries(actions.map((row) => [row.action, row._count])),
    entities: Object.fromEntries(entities.map((row) => [row.entity, row._count])),
  };
}

/** Последние действия для дашборда руководителя. */
export async function getRecentAudit(limit = 8) {
  return prisma.auditLog.findMany({
    orderBy: { id: "desc" },
    take: limit,
    include: { animal: { select: { inventoryNo: true, name: true } } },
  });
}

/** Проверка доступа к разделу (используется в навигации). */
export function sectionVisible(role: Role, section: Section) {
  return canSee(role, section);
}
