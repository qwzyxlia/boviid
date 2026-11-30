/**
 * Слой чтения. Все агрегаты считаются здесь, а не в UI-компонентах:
 * страницы остаются «глупыми» и легко кэшируются/тестируются.
 *
 * В комментариях к каждой метрике указано, из каких таблиц и полей она
 * получается — это важно для проверки формул на защите.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { Entity } from "./roles";
import {
  addDays,
  daysBetween,
  formatDate,
  formatDateShort,
  formatPercent,
  formatKg,
} from "./format";
import {
  ANIMAL_STATUS,
  DIAGNOSIS_CATEGORY_LABELS,
  DISPOSAL_KIND_LABELS,
  MILKING_CATEGORIES,
  PREGNANCY_LABELS,
  SEX_LABELS,
  STATUS_LABELS,
  VET_PLAN_INTERVALS,
  VET_TYPE_LABELS,
  type AnimalStatus,
  type VetType,
} from "./domain";

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function maxDate(...values: Array<Date | null | undefined>): Date | null {
  const dates = values.filter((value): value is Date => Boolean(value));
  if (!dates.length) return null;
  return new Date(Math.max(...dates.map((date) => date.getTime())));
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const MONTH_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_SHORT[month - 1]} ${String(year).slice(2)}`;
}

// ---------------------------------------------------------------------------
// Дашборд «Картина по стаду»
// ---------------------------------------------------------------------------

export interface HerdGroupSlice {
  id: number | null;
  name: string;
  category: string;
  count: number;
  share: number;
}

export interface StatusSlice {
  status: AnimalStatus;
  label: string;
  count: number;
  share: number;
}

export interface PlanItem {
  animalId: number;
  inventoryNo: number;
  name: string | null;
  groupName: string | null;
  type: VetType;
  label: string;
  due: Date;
  days: number;
}

export interface TrendPoint {
  key: string;
  label: string;
  avgMilk: number;
  count: number;
}

export interface IncompleteAnimal {
  id: number;
  inventoryNo: number;
  name: string | null;
  groupName: string | null;
  issues: string[];
}

export interface DashboardAlert {
  id: string;
  tone: "red" | "amber" | "green" | "blue";
  title: string;
  detail: string;
  href: string;
  badge: string;
}

export interface DashboardData {
  asOf: Date | null;
  importFinishedAt: Date | null;
  importRun: {
    sourceFile: string;
    rowsRead: number;
    animals: number;
    events: number;
    issues: number;
  } | null;
  incompleteList: IncompleteAnimal[];
  alerts: DashboardAlert[];
  health: {
    healthy: number;
    treatment: number;
    quarantine: number;
    observation: number;
    withdrawal: number;
  };
  kpi: {
    active: number;
    registry: number;
    total: number;
    milking: number;
    females: number;
    pregnant: number;
    checked: number;
    pregnantShare: number;
    avgMilk: number | null;
    milkCows: number;
    highScc: number;
    incomplete: number;
    overduePlan: number;
    soonPlan: number;
    planTotal: number;
  };
  groups: HerdGroupSlice[];
  statuses: StatusSlice[];
  planPreview: PlanItem[];
  planCounts: {
    overdue: number;
    soon: number;
    upcoming: number;
    total: number;
  };
  issues: {
    total: number;
    byCategory: Record<string, number>;
  };
  trend: TrendPoint[];
}

export async function getDashboardData(): Promise<DashboardData> {
  const today = todayUtc();

  const [
    activeAnimals,
    registry,
    total,
    statusGroups,
    importRun,
    issueGroups,
    activeInseminations,
    activeMilk,
    activeVetEvents,
    calvingMax,
    medicalMax,
    movementMax,
    milkAsOf,
    vetAsOf,
  ] = await Promise.all([
    prisma.animal.findMany({
      where: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE },
      select: {
        id: true,
        inventoryNo: true,
        name: true,
        inzh: true,
        sex: true,
        groupId: true,
        birthDate: true,
        healthStatus: true,
        milkWithdrawalUntil: true,
        group: { select: { id: true, name: true, category: true, sortOrder: true } },
      },
    }),
    prisma.animal.count({ where: { inRegistry: true } }),
    prisma.animal.count(),
    prisma.animal.groupBy({ by: ["status"], where: { inRegistry: true }, _count: true }),
    prisma.importRun.findFirst({ orderBy: { id: "desc" } }),
    prisma.dataQualityIssue.groupBy({ by: ["category"], _count: true }),
    prisma.insemination.findMany({
      where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } },
      select: { animalId: true, date: true, result: true },
      orderBy: { date: "asc" },
    }),
    prisma.milkTest.findMany({
      where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } },
      select: { animalId: true, date: true, milkKg: true, scc: true },
      orderBy: { date: "asc" },
    }),
    prisma.vetEvent.findMany({
      where: {
        animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE },
        type: { in: Object.keys(VET_PLAN_INTERVALS) },
      },
      select: { animalId: true, type: true, date: true },
      orderBy: { date: "asc" },
    }),
    prisma.calving.groupBy({
      by: ["motherId"],
      where: { mother: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } },
      _max: { date: true },
    }),
    prisma.medicalRecord.groupBy({
      by: ["animalId"],
      where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } },
      _max: { date: true },
    }),
    prisma.movement.groupBy({
      by: ["animalId"],
      where: { animal: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } },
      _max: { date: true },
    }),
    prisma.milkTest.aggregate({ _max: { date: true } }),
    prisma.vetEvent.aggregate({ _max: { date: true } }),
  ]);

  const activeIds = new Set(activeAnimals.map((animal) => animal.id));
  const animalById = new Map(activeAnimals.map((animal) => [animal.id, animal]));

  // --- Стельность ---------------------------------------------------------
  // Числитель: активные коровы, у которых результат ПОСЛЕДНЕГО УЗИ = «стельная»
  // (Insemination.result = PREGNANT). Знаменатель: все активные животные
  // женского пола — включая тёлок, которых ещё не осеменяли. Поэтому это доля
  // стельных в стаде, а не «процент успешных осеменений».
  const latestInsemination = new Map<number, { date: Date; result: string }>();
  for (const row of activeInseminations) latestInsemination.set(row.animalId, row);
  const knownUzi = [...latestInsemination.values()].filter((row) => row.result !== "UNKNOWN");
  const pregnant = knownUzi.filter((row) => row.result === "PREGNANT").length;
  // Пол в исходном реестре заполнен не у всех, поэтому маточное поголовье —
  // это все активные животные, кроме явно мужских. Иначе знаменатель занижен
  // и доля стельности получается больше 100%.
  const females = activeAnimals.filter((animal) => animal.sex !== "MALE").length;

  // --- Удой ----------------------------------------------------------------
  // Берём последнюю контрольную дойку каждой активной коровы (MilkTest),
  // отбрасываем нулевые значения (сухостой / нет данных) и усредняем.
  const latestMilk = new Map<number, { date: Date; milkKg: number | null; scc: number | null }>();
  for (const row of activeMilk) latestMilk.set(row.animalId, row);
  const recentMilk = [...latestMilk.values()].filter((row) => {
    if (row.milkKg === null || row.milkKg <= 0) return false;
    return daysBetween(row.date, today) <= 120;
  });
  const avgMilk = recentMilk.length
    ? recentMilk.reduce((sum, row) => sum + (row.milkKg ?? 0), 0) / recentMilk.length
    : null;
  const highScc = [...latestMilk.values()].filter(
    (row) => row.scc !== null && row.scc > 400 && daysBetween(row.date, today) <= 120,
  ).length;

  // --- Неполная история ----------------------------------------------------
  // Активное животное считается проблемным, если у него нет ИНЖ, не указана
  // группа ИЛИ нет ни одного события за 365 дней до сегодняшней даты.
  // События: осеменения, отёлы, дойки, ветжурнал, ветмероприятия, перемещения.
  const lastEvent = new Map<number, Date>();
  function remember(animalId: number, date: Date | null | undefined) {
    if (!date) return;
    const current = lastEvent.get(animalId);
    if (!current || date > current) lastEvent.set(animalId, date);
  }
  for (const row of activeInseminations) remember(row.animalId, row.date);
  for (const row of activeMilk) remember(row.animalId, row.date);
  for (const row of activeVetEvents) if (row.animalId) remember(row.animalId, row.date);
  for (const row of calvingMax) remember(row.motherId, row._max.date);
  for (const row of medicalMax) if (row.animalId) remember(row.animalId, row._max.date);
  for (const row of movementMax) remember(row.animalId, row._max.date);

  const incompleteList: IncompleteAnimal[] = activeAnimals
    .map((animal) => {
      const issues: string[] = [];
      if (!animal.inzh) issues.push("нет ИНЖ");
      if (!animal.groupId) issues.push("нет группы");
      const last = lastEvent.get(animal.id);
      if (!last) issues.push("нет событий");
      else if (daysBetween(last, today) > 365) issues.push(`последнее событие ${formatDate(last)}`);
      if (!issues.length) return null;
      return {
        id: animal.id,
        inventoryNo: animal.inventoryNo,
        name: animal.name,
        groupName: animal.group?.name ?? null,
        issues,
      };
    })
    .filter((item): item is IncompleteAnimal => item !== null)
    .sort((a, b) => a.inventoryNo - b.inventoryNo);

  const incomplete = incompleteList.length;

  // --- План ветмероприятий -------------------------------------------------
  // В Excel нет будущих дат, поэтому прогноз строим от последнего факта:
  // due = max(VetEvent.date) + нормативный интервал для типа мероприятия.
  // Просроченные — due < сегодня; скоро — в ближайшие 30 дней.
  const latestVet = new Map<string, Date>();
  for (const event of activeVetEvents) {
    latestVet.set(`${event.animalId}|${event.type}`, event.date);
  }

  const plan: PlanItem[] = [];
  for (const [key, lastDate] of latestVet) {
    const [animalIdRaw, typeRaw] = key.split("|");
    const animalId = Number(animalIdRaw);
    const animal = animalById.get(animalId);
    if (!animal) continue;
    const type = typeRaw as VetType;
    const interval = VET_PLAN_INTERVALS[type] ?? 365;
    const due = addDays(lastDate, interval);
    const days = daysBetween(today, due);
    if (days < -365) continue; // событие настолько старое, что план неактуален
    plan.push({
      animalId,
      inventoryNo: animal.inventoryNo,
      name: animal.name,
      groupName: animal.group?.name ?? null,
      type,
      label: VET_TYPE_LABELS[type] ?? type,
      due,
      days,
    });
  }

  const overduePlan = plan.filter((item) => item.days < 0).length;
  const soonPlan = plan.filter((item) => item.days >= 0 && item.days <= 30).length;
  const planPreview = plan
    .filter((item) => item.days >= -30)
    .sort((a, b) => a.due.getTime() - b.due.getTime())
    .slice(0, 6);

  // --- Оперативные алерты ------------------------------------------------
  // Это не «аналитика ради аналитики», а забытые задачи: срок ожидания
  // молока, контрольное УЗИ, просроченные обработки и карантин. Каждый алерт
  // кликабелен и ведёт либо в паспорт, либо в рабочий раздел.
  const alerts: DashboardAlert[] = [];
  const withdrawalSoon = activeAnimals
    .filter((animal) => {
      if (!animal.milkWithdrawalUntil) return false;
      const days = daysBetween(today, animal.milkWithdrawalUntil);
      return days >= 0 && days <= 2;
    })
    .sort((a, b) => (a.milkWithdrawalUntil?.getTime() ?? 0) - (b.milkWithdrawalUntil?.getTime() ?? 0));
  for (const animal of withdrawalSoon.slice(0, 3)) {
    const days = animal.milkWithdrawalUntil ? daysBetween(today, animal.milkWithdrawalUntil) : 0;
    alerts.push({
      id: `withdrawal-${animal.id}`,
      tone: days <= 1 ? "red" : "amber",
      title: `№ ${animal.inventoryNo}${animal.name ? ` ${animal.name}` : ""}: ожидание молока`,
      detail:
        days === 0
          ? "Срок истекает сегодня. Молоко не сдавать до подтверждения ветврача."
          : days === 1
            ? "Срок истекает завтра. Предупредите оператора."
            : `Осталось ${days} дн. до допуска молока.`,
      href: `/animals/${animal.inventoryNo}?animal=${animal.id}`,
      badge: "Молоко",
    });
  }

  const uziDue = activeAnimals.filter((animal) => {
    const last = latestInsemination.get(animal.id);
    return last && last.result === "UNKNOWN" && daysBetween(last.date, today) >= 32;
  });
  if (uziDue.length) {
    alerts.push({
      id: "uzi-due",
      tone: "blue",
      title: `${uziDue.length} коров без результата УЗИ`,
      detail: "Осеменение было более 32 дней назад — пора проверить стельность.",
      href: "/inseminations#uzi",
      badge: "УЗИ",
    });
  }

  if (overduePlan) {
    alerts.push({
      id: "vet-overdue",
      tone: "red",
      title: `${overduePlan} просроченных ветмероприятий`,
      detail: "План построен от последней фактической обработки. Проверьте журнал.",
      href: "/vet#plan",
      badge: "Ветплан",
    });
  }

  const quarantine = activeAnimals.filter((animal) => animal.healthStatus === "QUARANTINE").length;
  if (quarantine) {
    alerts.push({
      id: "quarantine",
      tone: "red",
      title: `${quarantine} животных в карантине`,
      detail: "Проверьте сроки карантина и ограничения по молоку.",
      href: "/vet#attention",
      badge: "Карантин",
    });
  }

  if (incomplete) {
    alerts.push({
      id: "incomplete",
      tone: "amber",
      title: `${incomplete} животных с неполной историей`,
      detail: "Нет ИНЖ, группы или событий более 365 дней — данные нельзя считать надёжными.",
      href: "/quality#incomplete",
      badge: "Данные",
    });
  }

  const health = {
    healthy: activeAnimals.filter((animal) => animal.healthStatus === "HEALTHY").length,
    treatment: activeAnimals.filter((animal) => animal.healthStatus === "TREATMENT").length,
    quarantine,
    observation: activeAnimals.filter((animal) => animal.healthStatus === "SICK").length,
    withdrawal: activeAnimals.filter(
      (animal) => animal.milkWithdrawalUntil && daysBetween(today, animal.milkWithdrawalUntil) >= 0,
    ).length,
  };

  // --- Структура стада -----------------------------------------------------
  const groupMap = new Map<string, HerdGroupSlice>();
  for (const animal of activeAnimals) {
    const name = animal.group?.name ?? "Без группы";
    const existing = groupMap.get(name) ?? {
      id: animal.group?.id ?? null,
      name,
      category: animal.group?.category ?? "OTHER",
      count: 0,
      share: 0,
    };
    existing.count += 1;
    groupMap.set(name, existing);
  }
  const groups = [...groupMap.values()]
    .map((group) => ({
      ...group,
      share: activeAnimals.length ? (group.count / activeAnimals.length) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // --- Статусы реестра -----------------------------------------------------
  const statuses: StatusSlice[] = statusGroups
    .map((row) => {
      const status = row.status as AnimalStatus;
      return {
        status,
        label: STATUS_LABELS[status] ?? status,
        count: row._count,
        share: registry ? (row._count / registry) * 100 : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  // --- Динамика удоя -------------------------------------------------------
  // Средний удой по текущему активному стаду за каждый календарный месяц.
  // Учитываются все контрольные дойки с положительным надоем; месяц берётся
  // по дате теста. Показываем 12 последних месяцев выгрузки.
  const monthMap = new Map<string, { sum: number; count: number }>();
  for (const row of activeMilk) {
    if (row.milkKg === null || row.milkKg <= 0) continue;
    const key = monthKey(row.date);
    const bucket = monthMap.get(key) ?? { sum: 0, count: 0 };
    bucket.sum += row.milkKg;
    bucket.count += 1;
    monthMap.set(key, bucket);
  }
  const trend = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([key, value]) => ({
      key,
      label: monthLabel(key),
      avgMilk: value.count ? value.sum / value.count : 0,
      count: value.count,
    }));

  const issuesByCategory = Object.fromEntries(
    issueGroups.map((row) => [row.category, row._count]),
  );
  const issueTotal = issueGroups.reduce((sum, row) => sum + row._count, 0);

  const asOf = maxDate(milkAsOf._max.date, vetAsOf._max.date, ...movementMax.map((row) => row._max.date));

  return {
    asOf,
    importFinishedAt: importRun?.finishedAt ?? null,
    importRun: importRun
      ? {
          sourceFile: importRun.sourceFile,
          rowsRead: importRun.rowsRead,
          animals: importRun.animals,
          events: importRun.events,
          issues: importRun.issues,
        }
      : null,
    incompleteList,
    alerts,
    health,
    kpi: {
      active: activeAnimals.length,
      registry,
      total,
      milking: activeAnimals.filter(
        (animal) =>
          animal.group &&
          (MILKING_CATEGORIES as string[]).includes(animal.group.category),
      ).length,
      females,
      pregnant,
      checked: knownUzi.length,
      pregnantShare: females ? (pregnant / females) * 100 : 0,
      avgMilk,
      milkCows: recentMilk.length,
      highScc,
      incomplete,
      overduePlan,
      soonPlan,
      planTotal: plan.length,
    },
    groups,
    statuses,
    planPreview,
    planCounts: {
      overdue: overduePlan,
      soon: soonPlan,
      upcoming: plan.filter((item) => item.days >= 0).length,
      total: plan.length,
    },
    issues: { total: issueTotal, byCategory: issuesByCategory },
    trend,
  };
}

// ---------------------------------------------------------------------------
// Реестр животных
// ---------------------------------------------------------------------------

export interface RegistryQuery {
  q?: string;
  status?: string;
  group?: string;
  breed?: string;
  scope?: string;
  problem?: string;
  sort?: string;
  dir?: string;
  page?: string;
}

export interface RegistryOptions {
  groups: Array<{ id: number; name: string; category: string; count: number }>;
  breeds: Array<{ id: number; name: string; count: number }>;
  statuses: Array<{ status: AnimalStatus; label: string; count: number }>;
  totals: {
    registry: number;
    all: number;
    active: number;
    noInzh: number;
    noGroup: number;
    restored: number;
    reused: number;
  };
  reusedInventoryNos: number[];
}

export async function getRegistryData(query: RegistryQuery) {
  const options = await getRegistryOptions();
  const pageSize = 20;

  const page = Math.max(1, Number(query.page ?? "1") || 1);
  const trimmed = (query.q ?? "").trim();
  const scopeAll = query.scope === "all";
  const problem = query.problem ?? "";

  const where: Prisma.AnimalWhereInput = {};
  if (!scopeAll) where.inRegistry = true;

  const or: Prisma.AnimalWhereInput[] = [];
  if (trimmed) {
    const lower = trimmed.toLowerCase();
    or.push({ searchKey: { contains: lower } });
    or.push({ inzh: { contains: trimmed.toUpperCase() } });
    const digits = trimmed.replace(/\D/g, "");
    if (digits) {
      or.push({ inzhDigits: { contains: digits } });
      const numeric = Number(digits);
      if (Number.isFinite(numeric)) or.push({ inventoryNo: numeric });
    }
  }
  if (or.length) where.OR = or;

  if (query.status && query.status in STATUS_LABELS) {
    where.status = query.status;
  }
  if (query.group) {
    const groupId = Number(query.group);
    if (Number.isFinite(groupId)) where.groupId = groupId;
  }
  if (query.breed) {
    const breedId = Number(query.breed);
    if (Number.isFinite(breedId)) where.breedId = breedId;
  }

  if (problem === "no-inzh") where.inzh = null;
  if (problem === "no-group") where.groupId = null;
  if (problem === "restored") where.inRegistry = false;
  if (problem === "reused") where.inventoryNo = { in: options.reusedInventoryNos };

  const sortKey = ["inventoryNo", "name", "birthDate", "status", "inzh"].includes(query.sort ?? "")
    ? (query.sort as string)
    : "inventoryNo";
  const dir: Prisma.SortOrder = query.dir === "desc" ? "desc" : "asc";
  const orderBy: Prisma.AnimalOrderByWithRelationInput[] = [];
  if (sortKey === "name") orderBy.push({ nameLower: dir });
  else if (sortKey === "birthDate") orderBy.push({ birthDate: dir });
  else if (sortKey === "status") orderBy.push({ status: dir });
  else if (sortKey === "inzh") orderBy.push({ inzh: dir });
  else orderBy.push({ inventoryNo: dir });
  orderBy.push({ id: "asc" });

  const [total, animals] = await Promise.all([
    prisma.animal.count({ where }),
    prisma.animal.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        inventoryNo: true,
        inzh: true,
        name: true,
        sex: true,
        birthDate: true,
        status: true,
        inRegistry: true,
        group: { select: { name: true, category: true } },
        breed: { select: { name: true } },
        disposal: { select: { date: true, kind: true } },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    animals,
    total,
    page: Math.min(page, totalPages),
    totalPages,
    pageSize,
    query: { ...query, page: String(page) },
    options,
    scopeAll,
  };
}

export async function getRegistryOptions(): Promise<RegistryOptions> {
  const [
    groups,
    groupCounts,
    breeds,
    breedCounts,
    statusGroups,
    registry,
    all,
    active,
    noInzh,
    noGroup,
    restored,
    reusedIssues,
  ] = await Promise.all([
    prisma.herdGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.animal.groupBy({ by: ["groupId"], where: { inRegistry: true }, _count: true }),
    prisma.breed.findMany({ orderBy: { name: "asc" } }),
    prisma.animal.groupBy({ by: ["breedId"], where: { inRegistry: true }, _count: true }),
    prisma.animal.groupBy({ by: ["status"], where: { inRegistry: true }, _count: true }),
    prisma.animal.count({ where: { inRegistry: true } }),
    prisma.animal.count(),
    prisma.animal.count({ where: { inRegistry: true, status: ANIMAL_STATUS.ACTIVE } }),
    prisma.animal.count({ where: { inRegistry: true, inzh: null } }),
    prisma.animal.count({ where: { inRegistry: true, groupId: null } }),
    prisma.animal.count({ where: { inRegistry: false } }),
    prisma.dataQualityIssue.findMany({
      where: { category: "REUSED_INVENTORY" },
      select: { recordRef: true },
    }),
  ]);

  const groupCountMap = new Map(groupCounts.map((row) => [row.groupId, row._count]));
  const breedCountMap = new Map(breedCounts.map((row) => [row.breedId, row._count]));
  const reusedInventoryNos = reusedIssues
    .map((issue) => Number(issue.recordRef))
    .filter((value) => Number.isFinite(value));

  return {
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      category: group.category,
      count: groupCountMap.get(group.id) ?? 0,
    })),
    breeds: breeds.map((breed) => ({
      id: breed.id,
      name: breed.name,
      count: breedCountMap.get(breed.id) ?? 0,
    })),
    statuses: statusGroups
      .map((row) => ({
        status: row.status as AnimalStatus,
        label: STATUS_LABELS[row.status as AnimalStatus] ?? row.status,
        count: row._count,
      }))
      .sort((a, b) => b.count - a.count),
    totals: {
      registry,
      all,
      active,
      noInzh,
      noGroup,
      restored,
      reused: reusedInventoryNos.length,
    },
    reusedInventoryNos,
  };
}

// ---------------------------------------------------------------------------
// Цифровой паспорт
// ---------------------------------------------------------------------------

export interface PassportCandidate {
  id: number;
  name: string | null;
  birthDate: Date | null;
  inzh: string | null;
  status: string;
  inRegistry: boolean;
  groupName: string | null;
}

export interface TimelineItem {
  key: string;
  date: Date;
  kind: "birth" | "insemination" | "calving" | "milk" | "medical" | "vet" | "movement" | "disposal";
  title: string;
  detail: string;
  badge?: string;
  tone: "green" | "red" | "amber" | "gray" | "blue";
  related?: { href: string; label: string };
  /** Сущность Prisma для редактирования/отмены; у «рождения» сущности нет. */
  entity?: Entity;
  entityId?: number;
  /** Кто внёс событие (для MANUAL — из аудита, для IMPORT — «из Excel»). */
  author?: string | null;
  /** IMPORT | MANUAL */
  source?: string | null;
}

export async function getPassport(inventoryNo: number, animalId?: number) {
  const siblings = await prisma.animal.findMany({
    where: { inventoryNo },
    orderBy: { birthDate: "asc" },
    select: {
      id: true,
      name: true,
      birthDate: true,
      inzh: true,
      status: true,
      inRegistry: true,
      group: { select: { name: true } },
    },
  });

  if (!siblings.length) return null;

  const selectedId =
    animalId && siblings.some((item) => item.id === animalId)
      ? animalId
      : siblings.length === 1
        ? siblings[0].id
        : null;

  if (!selectedId) {
    return {
      kind: "candidates" as const,
      candidates: siblings.map((item) => ({
        id: item.id,
        name: item.name,
        birthDate: item.birthDate,
        inzh: item.inzh,
        status: item.status,
        inRegistry: item.inRegistry,
        groupName: item.group?.name ?? null,
      })) satisfies PassportCandidate[],
      animal: null,
    };
  }

  const animal = await prisma.animal.findUnique({
    where: { id: selectedId },
    include: {
      group: true,
      breed: true,
      mother: { select: { id: true, inventoryNo: true, name: true, inzh: true } },
      father: true,
      inseminations: {
        orderBy: { date: "desc" },
        include: { bull: { select: { code: true, name: true } } },
      },
      calvings: {
        orderBy: { date: "desc" },
        include: { calf: { select: { id: true, inventoryNo: true, name: true, sex: true } } },
      },
      calvingsAsCalf: {
        orderBy: { date: "desc" },
        include: { mother: { select: { id: true, inventoryNo: true, name: true, inzh: true } } },
      },
      milkTests: { orderBy: { date: "desc" }, take: 36 },
      medicalRecords: {
        orderBy: { date: "desc" },
        include: { diagnosis: true },
      },
      vetEvents: { orderBy: { date: "desc" }, take: 60 },
      movements: {
        orderBy: { date: "desc" },
        take: 24,
        include: {
          fromGroup: { select: { name: true } },
          toGroup: { select: { name: true } },
        },
      },
      disposal: true,
      issues: { orderBy: { id: "desc" } },
    },
  });

  if (!animal) return null;

  const today = todayUtc();
  const auditCreates = await prisma.auditLog.findMany({
    where: { animalId: selectedId, action: "CREATE" },
    orderBy: { id: "asc" },
    select: { entity: true, entityId: true, actorName: true },
  });
  const authorByKey = new Map<string, string>();
  for (const row of auditCreates) {
    if (row.entityId !== null) authorByKey.set(`${row.entity}:${row.entityId}`, row.actorName);
  }
  const authorFor = (entity: string, id: number) => authorByKey.get(`${entity}:${id}`) ?? null;
  const lastInsemination = animal.inseminations[0] ?? null;
  const lastCalving = animal.calvings[0] ?? null;
  const latestMilk = animal.milkTests[0] ?? null;
  const milkValues = animal.milkTests
    .map((test) => test.milkKg)
    .filter((value): value is number => value !== null && value > 0);
  const avgMilk = milkValues.length
    ? milkValues.slice(0, 5).reduce((sum, value) => sum + value, 0) /
      Math.min(5, milkValues.length)
    : null;

  // Ограничение по молоку: дата лечения + курс + срок ожидания.
  const withdrawalUntil = maxDate(
    ...animal.medicalRecords.map((record) =>
      addDays(record.date, (record.courseDays ?? 0) + (record.milkWithdrawalDays ?? 0)),
    ),
  );
  const treatmentUntil = maxDate(
    ...animal.medicalRecords.map((record) => addDays(record.date, record.courseDays ?? 0)),
  );

  const latestVetByType = new Map<string, Date>();
  for (const event of animal.vetEvents) {
    if (!latestVetByType.has(event.type)) latestVetByType.set(event.type, event.date);
  }
  const planCandidates = [...latestVetByType.entries()]
    .map(([type, date]) => {
      const interval = VET_PLAN_INTERVALS[type as VetType] ?? 365;
      const due = addDays(date, interval);
      return { type: type as VetType, due, days: daysBetween(today, due) };
    })
    .sort((a, b) => Math.abs(a.days) - Math.abs(b.days));
  const nextPlan = planCandidates[0] ?? null;

  const daysInMilk = lastCalving
    ? Math.max(0, daysBetween(lastCalving.date, today))
    : null;

  const mother = animal.mother ?? animal.calvingsAsCalf[0]?.mother ?? null;
  const calves = animal.calvings
    .map((calving) => calving.calf)
    .filter((calf): calf is NonNullable<typeof calf> => Boolean(calf));

  // Единый таймлайн: домен-события сливаются и сортируются по дате.
  const timeline: TimelineItem[] = [];
  if (animal.birthDate) {
    timeline.push({
      key: "birth",
      date: animal.birthDate,
      kind: "birth",
      title: "Рождение",
      detail: animal.origin ? `Происхождение: ${animal.origin}` : "Дата рождения",
      tone: "gray",
    });
  }
  for (const row of animal.inseminations) {
    timeline.push({
      key: `ins-${row.id}`,
      date: row.date,
      kind: "insemination",
      title: "Осеменение",
      detail: [row.bull?.name ?? row.bullRaw, row.technician, row.heatDetection]
        .filter(Boolean)
        .join(" · "),
      badge: PREGNANCY_LABELS[row.result] ?? row.result,
      tone: row.result === "PREGNANT" ? "green" : row.result === "OPEN" ? "red" : "gray",
      entity: "Insemination",
      entityId: row.id,
      author: authorFor("Insemination", row.id),
      source: row.source,
    });
  }
  for (const row of animal.calvings) {
    timeline.push({
      key: `cal-${row.id}`,
      date: row.date,
      kind: "calving",
      title: "Отёл",
      detail: [
        row.lactationNo ? `лактация ${row.lactationNo}` : null,
        row.calfSex === "FEMALE" ? "тёлочка" : row.calfSex === "MALE" ? "бычок" : null,
        row.calfWeightKg ? `${row.calfWeightKg} кг` : null,
        row.course === "ASSISTED" ? "с помощью" : row.course === "HARD" ? "тяжёлый" : null,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: "green",
      related: row.calf
        ? {
            href: `/animals/${row.calf.inventoryNo}?animal=${row.calf.id}`,
            label: `телёнок ${row.calf.inventoryNo}`,
          }
        : row.calfInventoryNo
          ? { href: `/animals/${row.calfInventoryNo}`, label: `телёнок ${row.calfInventoryNo}` }
          : undefined,
      entity: "Calving",
      entityId: row.id,
      author: authorFor("Calving", row.id),
      source: row.source,
    });
  }
  for (const row of animal.milkTests.slice(0, 6)) {
    timeline.push({
      key: `milk-${row.id}`,
      date: row.date,
      kind: "milk",
      title: "Контрольная дойка",
      detail: [
        row.milkKg !== null ? `${row.milkKg} кг` : null,
        row.fatPct !== null ? `жир ${row.fatPct}%` : null,
        row.proteinPct !== null ? `белок ${row.proteinPct}%` : null,
        row.scc !== null ? `SCC ${row.scc}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: row.scc !== null && row.scc > 400 ? "amber" : "blue",
      entity: "MilkTest",
      entityId: row.id,
      author: authorFor("MilkTest", row.id),
      source: row.source,
    });
  }
  for (const row of animal.medicalRecords) {
    timeline.push({
      key: `med-${row.id}`,
      date: row.date,
      kind: "medical",
      title: `Лечение: ${row.diagnosis?.name ?? row.diagnosisRaw ?? "диагноз не указан"}`,
      detail: [row.drug, row.dose, row.courseDays ? `${row.courseDays} дн.` : null]
        .filter(Boolean)
        .join(" · "),
      tone: "red",
      entity: "MedicalRecord",
      entityId: row.id,
      author: authorFor("MedicalRecord", row.id),
      source: row.source,
    });
  }
  for (const row of animal.vetEvents.slice(0, 12)) {
    timeline.push({
      key: `vet-${row.id}`,
      date: row.date,
      kind: "vet",
      title: VET_TYPE_LABELS[row.type as VetType] ?? row.typeRaw ?? "Ветмероприятие",
      detail: [row.method, row.resultRaw, row.series ? `серия ${row.series}` : null]
        .filter(Boolean)
        .join(" · "),
      tone: row.result === "POSITIVE" ? "red" : "green",
      entity: "VetEvent",
      entityId: row.id,
      author: authorFor("VetEvent", row.id),
      source: row.source,
    });
  }
  for (const row of animal.movements.slice(0, 8)) {
    timeline.push({
      key: `mov-${row.id}`,
      date: row.date,
      kind: "movement",
      title: "Перемещение",
      detail: `${row.fromGroup?.name ?? row.fromRaw ?? "—"} → ${
        row.toGroup?.name ?? row.toRaw ?? "—"
      }${row.reason ? ` · ${row.reason}` : ""}`,
      tone: "gray",
      entity: "Movement",
      entityId: row.id,
      author: authorFor("Movement", row.id),
      source: row.source,
    });
  }
  if (animal.disposal) {
    timeline.push({
      key: "disposal",
      date: animal.disposal.date,
      kind: "disposal",
      title: "Выбытие",
      detail: [
        DISPOSAL_KIND_LABELS[animal.disposal.kind ?? "OTHER"],
        animal.disposal.reason,
        animal.disposal.actNo ? `акт ${animal.disposal.actNo}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: "red",
      entity: "Disposal",
      entityId: animal.disposal.id,
      author: authorFor("Disposal", animal.disposal.id),
      source: animal.disposal.source,
    });
  }
  timeline.sort((a, b) => b.date.getTime() - a.date.getTime());

  const milkChart = [...animal.milkTests]
    .reverse()
    .filter((test) => test.milkKg !== null)
    .slice(-12)
    .map((test) => ({
      date: test.date,
      label: formatDateShort(test.date),
      milk: test.milkKg ?? 0,
      fat: test.fatPct,
      protein: test.proteinPct,
      scc: test.scc,
    }));

  const qualityFlags: string[] = [];
  if (!animal.inRegistry) qualityFlags.push("Карточка восстановлена из событий: в реестре животного нет");
  if (!animal.inzh) qualityFlags.push("Не указан ИНЖ");
  if (siblings.length > 1) qualityFlags.push(`Инвентарный номер используется ${siblings.length} раз — проверьте дату рождения`);
  if (animal.medicalRecords.some((row) => row.linkStatus !== "LINKED")) {
    qualityFlags.push("Есть ветзаписи с неоднозначной привязкой");
  }

  return {
    kind: "full" as const,
    animal,
    siblings: siblings.map((item) => ({
      id: item.id,
      name: item.name,
      birthDate: item.birthDate,
      inzh: item.inzh,
      status: item.status,
      inRegistry: item.inRegistry,
      groupName: item.group?.name ?? null,
    })) satisfies PassportCandidate[],
    selectedId,
    mother,
    father: animal.father,
    calves,
    lastInsemination,
    lastCalving,
    latestMilk,
    avgMilk,
    daysInMilk,
    withdrawalUntil: withdrawalUntil && withdrawalUntil >= today ? withdrawalUntil : null,
    treatmentUntil: treatmentUntil && treatmentUntil >= today ? treatmentUntil : null,
    nextPlan,
    timeline: timeline.slice(0, 80),
    milkChart,
    qualityFlags,
    ageAt: today,
    sexLabel: SEX_LABELS[(animal.sex as keyof typeof SEX_LABELS) ?? "UNKNOWN"] ?? "Не указан",
    lastMedical: animal.medicalRecords[0] ?? null,
    lastVet: animal.vetEvents[0] ?? null,
    diagnosisCategory:
      animal.medicalRecords[0]?.diagnosis?.category
        ? DIAGNOSIS_CATEGORY_LABELS[animal.medicalRecords[0].diagnosis.category] ?? null
        : null,
    today,
  };
}

// ---------------------------------------------------------------------------
// Качество данных
// ---------------------------------------------------------------------------

export async function getQualityData(category?: string) {
  const where: Prisma.DataQualityIssueWhereInput = category ? { category } : {};
  const [byCategory, bySeverity, total, filteredTotal, issueRows, importRun] = await Promise.all([
    prisma.dataQualityIssue.groupBy({ by: ["category"], _count: true }),
    prisma.dataQualityIssue.groupBy({ by: ["severity"], _count: true }),
    prisma.dataQualityIssue.count(),
    prisma.dataQualityIssue.count({ where }),
    prisma.dataQualityIssue.findMany({
      where,
      orderBy: { id: "desc" },
      take: 2000,
      include: {
        animal: { select: { id: true, inventoryNo: true, name: true } },
      },
    }),
    prisma.importRun.findFirst({ orderBy: { id: "desc" } }),
  ]);

  // Prisma не умеет сортировать по «важности» в нужном порядке (ERROR →
  // WARNING → INFO), поэтому сортируем на сервере и отдаём первые 80.
  const severityRank: Record<string, number> = { ERROR: 0, WARNING: 1, INFO: 2 };
  const issues = issueRows
    .sort((a, b) => (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3))
    .slice(0, 80);

  let stats: Record<string, unknown> | null = null;
  if (importRun?.statsJson) {
    try {
      stats = JSON.parse(importRun.statsJson) as Record<string, unknown>;
    } catch {
      stats = null;
    }
  }

  return {
    byCategory: Object.fromEntries(byCategory.map((row) => [row.category, row._count])),
    bySeverity: Object.fromEntries(bySeverity.map((row) => [row.severity, row._count])),
    total,
    filteredTotal,
    issues,
    importRun,
    stats,
  };
}

// ---------------------------------------------------------------------------
// Вспомогательные форматтеры для карточек
// ---------------------------------------------------------------------------

export function formatShare(value: number): string {
  return formatPercent(value, 0);
}

export function formatMilk(value: number | null): string {
  return formatKg(value, 1);
}

export type PassportResult = NonNullable<Awaited<ReturnType<typeof getPassport>>>;
export type PassportFull = Extract<PassportResult, { kind: "full" }>;
export type PassportCandidates = Extract<PassportResult, { kind: "candidates" }>;
