import { prisma } from "@/lib/prisma";
import {
  ANIMAL_STATUS,
  HEALTH_STATUS_LABELS,
  STATUS_LABELS,
  VET_PLAN_INTERVALS,
  VET_TYPE_LABELS,
  type AnimalStatus,
  type VetType,
} from "@/lib/domain";
import { addDays, daysBetween } from "@/lib/format";

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export interface WorkspaceAlert {
  id: string;
  tone: "red" | "amber" | "green" | "blue";
  title: string;
  detail: string;
  href: string;
  badge?: string;
}

// ---------------------------------------------------------------------------
// Ветеринария
// ---------------------------------------------------------------------------

export async function getVetWorkspace(assignedGroupId?: number | null) {
  const today = todayUtc();
  const scope = assignedGroupId ? { groupId: assignedGroupId } : {};

  const [attention, withdrawals, recentMedical, recentVet, latestInseminations, vetEvents, positiveEvents] =
    await Promise.all([
      prisma.animal.findMany({
        where: {
          inRegistry: true,
          status: ANIMAL_STATUS.ACTIVE,
          healthStatus: { in: ["TREATMENT", "QUARANTINE", "SICK"] },
          ...scope,
        },
        orderBy: [{ healthStatus: "asc" }, { inventoryNo: "asc" }],
        take: 12,
        select: {
          id: true,
          inventoryNo: true,
          name: true,
          healthStatus: true,
          milkWithdrawalUntil: true,
          group: { select: { name: true } },
        },
      }),
      prisma.animal.findMany({
        where: {
          inRegistry: true,
          status: ANIMAL_STATUS.ACTIVE,
          milkWithdrawalUntil: { gte: today, lte: addDays(today, 3) },
          ...scope,
        },
        orderBy: { milkWithdrawalUntil: "asc" },
        take: 12,
        select: {
          id: true,
          inventoryNo: true,
          name: true,
          milkWithdrawalUntil: true,
          group: { select: { name: true } },
        },
      }),
      prisma.medicalRecord.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 12,
        include: {
          diagnosis: { select: { name: true, category: true } },
          animal: {
            select: { id: true, inventoryNo: true, name: true, group: { select: { name: true } } },
          },
        },
      }),
      prisma.vetEvent.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 12,
        include: {
          animal: { select: { id: true, inventoryNo: true, name: true } },
        },
      }),
      prisma.insemination.findMany({
        where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE, ...scope } },
        orderBy: [{ date: "asc" }, { id: "asc" }],
        select: { animalId: true, date: true, result: true, animal: { select: { inventoryNo: true, name: true } } },
      }),
      prisma.vetEvent.groupBy({
        by: ["animalId", "type"],
        where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE, ...scope } },
        _max: { date: true },
      }),
      prisma.vetEvent.findMany({
        where: {
          result: "POSITIVE",
          animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE, ...scope },
        },
        orderBy: { date: "desc" },
        take: 5,
        include: { animal: { select: { id: true, inventoryNo: true, name: true } } },
      }),
    ]);

  const latestByAnimal = new Map<number, { date: Date; result: string; animal: { inventoryNo: number; name: string | null } }>();
  for (const row of latestInseminations) latestByAnimal.set(row.animalId, row);

  const uziDue = [...latestByAnimal.entries()]
    .filter(([, row]) => row.result === "UNKNOWN" && daysBetween(row.date, today) >= 32)
    .map(([animalId, row]) => ({
      animalId,
      inventoryNo: row.animal.inventoryNo,
      name: row.animal.name,
      date: row.date,
      days: daysBetween(row.date, today),
    }))
    .sort((a, b) => b.days - a.days)
    .slice(0, 8);

  const plan = vetEvents
    .map((row) => {
      const type = row.type as VetType;
      const due = addDays(row._max.date ?? today, VET_PLAN_INTERVALS[type] ?? 365);
      return { animalId: row.animalId, type, due, days: daysBetween(today, due) };
    })
    .filter((row) => row.days < 30)
    .sort((a, b) => a.due.getTime() - b.due.getTime());

  const alerts: WorkspaceAlert[] = [];
  for (const row of withdrawals) {
    const days = row.milkWithdrawalUntil ? daysBetween(today, row.milkWithdrawalUntil) : null;
    alerts.push({
      id: `withdrawal-${row.id}`,
      tone: days !== null && days <= 1 ? "red" : "amber",
      title: `№ ${row.inventoryNo}${row.name ? ` ${row.name}` : ""}: ожидание молока`,
      detail:
        days === 0
          ? "Срок истекает сегодня — молоко пока не сдавать"
          : days === 1
            ? "Срок истекает завтра"
            : `Осталось ${days} дн.`,
      href: `/animals/${row.inventoryNo}?animal=${row.id}`,
      badge: HEALTH_STATUS_LABELS.TREATMENT,
    });
  }
  for (const row of uziDue.slice(0, 3)) {
    alerts.push({
      id: `uzi-${row.animalId}`,
      tone: "blue",
      title: `№ ${row.inventoryNo}${row.name ? ` ${row.name}` : ""}: проверить стельность`,
      detail: `Осеменение ${row.date.toLocaleDateString("ru-RU")} · ${row.days} дн. без результата УЗИ`,
      href: `/animals/${row.inventoryNo}`,
      badge: "УЗИ",
    });
  }
  const overdue = plan.filter((row) => row.days < 0);
  if (overdue.length) {
    alerts.push({
      id: "plan-overdue",
      tone: "red",
      title: `${overdue.length} просроченных ветмероприятий`,
      detail: `Ближайшее: ${VET_TYPE_LABELS[overdue[0].type] ?? overdue[0].type}, ${Math.abs(overdue[0].days)} дн. назад`,
      href: "/vet#plan",
      badge: "План",
    });
  }
  const quarantine = attention.filter((row) => row.healthStatus === "QUARANTINE").length;
  if (quarantine) {
    alerts.push({
      id: "quarantine",
      tone: "red",
      title: `${quarantine} животных в карантине`,
      detail: "Проверьте сроки и условия выхода из карантина",
      href: "/vet#attention",
      badge: "Карантин",
    });
  }

  return {
    attention,
    withdrawals,
    recentMedical,
    recentVet,
    uziDue,
    plan: plan.slice(0, 10),
    positiveEvents,
    alerts: alerts.slice(0, 8),
    counts: {
      treatment: attention.filter((row) => row.healthStatus === "TREATMENT").length,
      quarantine: attention.filter((row) => row.healthStatus === "QUARANTINE").length,
      observation: attention.filter((row) => row.healthStatus === "SICK").length,
      withdrawal: withdrawals.length,
      overdue: overdue.length,
      uziDue: uziDue.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Осеменения
// ---------------------------------------------------------------------------

export async function getInseminationWorkspace() {
  const today = todayUtc();
  const [recent, latest, bulls, monthCount] = await Promise.all([
    prisma.insemination.findMany({
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 25,
      include: {
        animal: { select: { id: true, inventoryNo: true, name: true, group: { select: { name: true } } } },
        bull: { select: { code: true, name: true } },
      },
    }),
    prisma.insemination.findMany({
      where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      select: { animalId: true, date: true, result: true },
    }),
    prisma.bull.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    prisma.insemination.count({ where: { date: { gte: addDays(today, -30) } } }),
  ]);

  const latestByAnimal = new Map<number, { date: Date; result: string }>();
  for (const row of latest) latestByAnimal.set(row.animalId, row);
  const known = [...latestByAnimal.values()].filter((row) => row.result !== "UNKNOWN");
  const pregnant = known.filter((row) => row.result === "PREGNANT").length;

  return {
    recent,
    bulls,
    stats: {
      last30days: monthCount,
      pregnantShare: known.length ? (pregnant / known.length) * 100 : 0,
      checked: known.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Перемещения
// ---------------------------------------------------------------------------

export async function getMovementWorkspace(assignedGroupId?: number | null) {
  const [recent, groups, counts] = await Promise.all([
    prisma.movement.findMany({
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 30,
      include: {
        animal: {
          select: {
            id: true,
            inventoryNo: true,
            name: true,
            ...(assignedGroupId ? {} : {}),
          },
        },
        fromGroup: { select: { name: true } },
        toGroup: { select: { name: true } },
      },
    }),
    prisma.herdGroup.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, category: true },
    }),
    prisma.animal.groupBy({
      by: ["groupId"],
      where: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE },
      _count: true,
    }),
  ]);

  const countMap = new Map(counts.map((row) => [row.groupId, row._count]));
  return {
    recent,
    groups: groups.map((group) => ({ ...group, count: countMap.get(group.id) ?? 0 })),
  };
}

// ---------------------------------------------------------------------------
// Цифровые паспорта (быстрый вход в карточки)
// ---------------------------------------------------------------------------

export async function getPassportsData(query: { q?: string; group?: string; health?: string; page?: string }) {
  const pageSize = 24;
  const page = Math.max(1, Number(query.page ?? "1") || 1);
  const trimmed = (query.q ?? "").trim();
  const where = {
    inRegistry: true,
    status: ANIMAL_STATUS.ACTIVE,
    ...(query.group ? { groupId: Number(query.group) } : {}),
    ...(query.health ? { healthStatus: query.health } : {}),
    ...(trimmed
      ? {
          OR: [
            { searchKey: { contains: trimmed.toLowerCase() } },
            { inzh: { contains: trimmed.toUpperCase() } },
          ],
        }
      : {}),
  };

  const [total, animals, groups] = await Promise.all([
    prisma.animal.count({ where }),
    prisma.animal.findMany({
      where,
      orderBy: { inventoryNo: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        inventoryNo: true,
        inzh: true,
        name: true,
        status: true,
        healthStatus: true,
        birthDate: true,
        group: { select: { name: true } },
        breed: { select: { name: true } },
        inseminations: { orderBy: { date: "desc" }, take: 1, select: { result: true, date: true } },
        milkTests: { orderBy: { date: "desc" }, take: 1, select: { milkKg: true, date: true } },
      },
    }),
    prisma.herdGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    animals: animals.map((animal) => ({
      ...animal,
      statusLabel: STATUS_LABELS[animal.status as AnimalStatus] ?? animal.status,
      healthLabel: HEALTH_STATUS_LABELS[animal.healthStatus] ?? animal.healthStatus,
      pregnancy: animal.inseminations[0]?.result ?? "UNKNOWN",
      lastMilk: animal.milkTests[0]?.milkKg ?? null,
    })),
    total,
    page: Math.min(page, totalPages),
    totalPages,
    pageSize,
    groups,
    query,
  };
}

// ---------------------------------------------------------------------------
// Упрощённый экран оператора
// ---------------------------------------------------------------------------

export async function getOperatorWorkspace(assignedGroupId?: number | null) {
  const today = todayUtc();
  const groupId = assignedGroupId ?? null;

  const [animals, groups, recentMilk, recentMovements] = await Promise.all([
    groupId
      ? prisma.animal.findMany({
          where: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE, groupId },
          orderBy: { inventoryNo: "asc" },
          take: 60,
          select: {
            id: true,
            inventoryNo: true,
            name: true,
            healthStatus: true,
            milkWithdrawalUntil: true,
          },
        })
      : [],
    prisma.herdGroup.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, category: true },
    }),
    prisma.milkTest.findMany({
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 8,
      include: { animal: { select: { id: true, inventoryNo: true, name: true } } },
    }),
    prisma.movement.findMany({
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 8,
      include: {
        animal: { select: { id: true, inventoryNo: true, name: true } },
        toGroup: { select: { name: true } },
      },
    }),
  ]);

  void today;
  return {
    animals,
    groups,
    recentMilk,
    recentMovements,
    groupName: groupId ? groups.find((group) => group.id === groupId)?.name ?? null : null,
  };
}
