"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { can, roleLabel } from "@/lib/roles";
import { snapshotRecord, writeAudit } from "@/lib/audit";
import { recomputeAnimalHealth } from "@/lib/health";
import { eventDefinition } from "@/lib/events";
import {
  CALVING_COURSE_LABELS,
  DISPOSAL_KIND_LABELS,
  VET_TYPE_LABELS,
  VET_TYPES,
  type VetType,
} from "@/lib/domain";
import {
  dateToInput,
  readBool,
  readDate,
  readFloat,
  readInt,
  readOptionalString,
  readString,
  todayUtc,
  validateEventDate,
  numericRange,
  type FieldErrors,
} from "@/lib/validation";

export interface EventActionState {
  ok: boolean;
  message: string;
  errors?: FieldErrors;
}

const PREGNANCY_RESULTS = new Set(["UNKNOWN", "PREGNANT", "OPEN"]);
const CALVING_COURSES = new Set(Object.keys(CALVING_COURSE_LABELS));
const VET_RESULTS = new Set(["UNKNOWN", "NEGATIVE", "POSITIVE", "NA"]);
const DISPOSAL_KINDS = new Set(Object.keys(DISPOSAL_KIND_LABELS));

type Tx = Prisma.TransactionClient;

interface AnimalForAction {
  id: number;
  inventoryNo: number;
  name: string | null;
  birthDate: Date | null;
  groupId: number | null;
  status: string;
  sex: string | null;
  disposal: { date: Date; kind: string | null } | null;
}

function visibleEntity(raw: string) {
  return eventDefinition(raw as never);
}

function entityLabel(entity: string) {
  return eventDefinition(entity as never)?.shortLabel ?? entity;
}

function recordSummary(entity: string, animal: AnimalForAction, detail: string) {
  return `${entityLabel(entity)} · № ${animal.inventoryNo}${animal.name ? ` ${animal.name}` : ""}: ${detail}`;
}

/**
 * Проверка «закреплённых животных». Если руководитель назначил ветврачу или
 * оператору группу, сотрудник не может менять записи животного из другой
 * группы. Проверка стоит на сервере, а не только в UI: селект в форме — это
 * удобство, а не граница безопасности.
 */
function assignedGroupError(
  actor: Awaited<ReturnType<typeof requireUser>>,
  animal: AnimalForAction,
): string | null {
  if (!actor.assignedGroupId) return null;
  if (actor.role !== "VET" && actor.role !== "OPERATOR") return null;
  if (animal.groupId === actor.assignedGroupId) return null;
  return `${roleLabel(actor.role)} закреплён(а) за группой «${actor.assignedGroupName ?? actor.assignedGroupId}» и не может менять это животное`;
}

function revalidateEventPaths(animal: AnimalForAction) {
  revalidatePath("/");
  revalidatePath("/animals");
  revalidatePath(`/animals/${animal.inventoryNo}`);
  revalidatePath("/vet");
  revalidatePath("/inseminations");
  revalidatePath("/movements");
  revalidatePath("/audit");
  revalidatePath("/users");
}

async function loadAnimal(animalId: number): Promise<AnimalForAction | null> {
  return prisma.animal.findUnique({
    where: { id: animalId },
    select: {
      id: true,
      inventoryNo: true,
      name: true,
      birthDate: true,
      groupId: true,
      status: true,
      sex: true,
      disposal: { select: { date: true, kind: true } },
    },
  });
}

async function resolveAnimal(formData: FormData, errors: FieldErrors): Promise<AnimalForAction | null> {
  const animalId = readInt(formData, "animalId");
  if (animalId) return loadAnimal(animalId);

  const inventoryNo = readInt(formData, "inventoryNo");
  if (!inventoryNo) {
    errors.animalId = "Выберите животное";
    return null;
  }
  const matches = await prisma.animal.findMany({
    where: { inventoryNo },
    select: { id: true, inRegistry: true, status: true },
    orderBy: { birthDate: "asc" },
  });
  if (!matches.length) {
    errors.animalId = `Животное с инвентарным № ${inventoryNo} не найдено`;
    return null;
  }
  if (matches.length > 1) {
    errors.animalId = `Под № ${inventoryNo} несколько особей — откройте паспорт и выберите нужную`;
    return null;
  }
  return loadAnimal(matches[0].id);
}

/** Общая проверка даты и прав; возвращает дату события. */
function parseDateForAnimal(
  formData: FormData,
  animal: AnimalForAction,
  errors: FieldErrors,
  options: { allowAfterDisposal?: boolean } = {},
): Date | null {
  const date = readDate(formData, "date");
  const message = validateEventDate(date, {
    birthDate: animal.birthDate,
    disposalDate: options.allowAfterDisposal ? null : animal.disposal?.date ?? null,
  });
  if (message) errors.date = message;
  return date;
}

/** Payload + побочные данные (например, целевая группа перемещения). */
interface ParsedPayload {
  data: Record<string, unknown>;
  toGroupId?: number | null;
  disposalKind?: string | null;
}

function parsePayload(
  entity: string,
  formData: FormData,
  animal: AnimalForAction,
  actor: Awaited<ReturnType<typeof requireUser>>,
  errors: FieldErrors,
): ParsedPayload | null {
  const date = parseDateForAnimal(formData, animal, errors, {
    allowAfterDisposal: entity === "Disposal",
  });
  if (!date) return null;

  if (entity === "Insemination") {
    const result = readString(formData, "result") || "UNKNOWN";
    if (!PREGNANCY_RESULTS.has(result)) errors.result = "Недопустимый результат УЗИ";
    const ultrasoundDate = readDate(formData, "ultrasoundDate");
    if (ultrasoundDate && ultrasoundDate < date) {
      errors.ultrasoundDate = "УЗИ не может быть раньше осеменения";
    }
    return {
      data: {
        animalId: animal.id,
        date,
        bullId: readInt(formData, "bullId"),
        sexedSemen: readBool(formData, "sexedSemen"),
        technician: readOptionalString(formData, "technician"),
        heatDetection: readOptionalString(formData, "heatDetection"),
        ultrasoundDate,
        result,
        source: "MANUAL",
      },
    };
  }

  if (entity === "Calving") {
    const lactationNo = readInt(formData, "lactationNo");
    const course = readString(formData, "course") || "UNKNOWN";
    if (!CALVING_COURSES.has(course)) errors.course = "Недопустимый ход отёла";
    const calfSex = readString(formData, "calfSex") || "UNKNOWN";
    if (!["FEMALE", "MALE", "UNKNOWN"].includes(calfSex)) errors.calfSex = "Недопустимый пол телёнка";
    const weightError = numericRange(readFloat(formData, "calfWeightKg"), {
      min: 0,
      max: 120,
      label: "Вес телёнка",
    });
    if (weightError) errors.calfWeightKg = weightError;
    return {
      data: {
        motherId: animal.id,
        date,
        lactationNo,
        course,
        calfSex,
        calfWeightKg: readFloat(formData, "calfWeightKg"),
        calfInventoryNo: readInt(formData, "calfInventoryNo"),
        notes: readOptionalString(formData, "notes"),
        source: "MANUAL",
      },
    };
  }

  if (entity === "MilkTest") {
    const milkKg = readFloat(formData, "milkKg");
    const milkError = numericRange(milkKg, { min: 0, max: 80, label: "Надой", required: true });
    if (milkError) errors.milkKg = milkError;
    for (const [key, label, max] of [
      ["fatPct", "Жир", 15],
      ["proteinPct", "Белок", 15],
    ] as const) {
      const value = readFloat(formData, key);
      const error = numericRange(value, { min: 0, max, label });
      if (error) errors[key] = error;
    }
    const scc = readInt(formData, "scc");
    const sccError = numericRange(scc, { min: 0, max: 10000, label: "SCC" });
    if (sccError) errors.scc = sccError;
    const dim = readInt(formData, "dim");
    const dimError = numericRange(dim, { min: 0, max: 999, label: "DIM" });
    if (dimError) errors.dim = dimError;
    return {
      data: {
        animalId: animal.id,
        date,
        milkKg,
        fatPct: readFloat(formData, "fatPct"),
        proteinPct: readFloat(formData, "proteinPct"),
        scc,
        dim,
        source: "MANUAL",
      },
    };
  }

  if (entity === "MedicalRecord") {
    const diagnosisId = readInt(formData, "diagnosisId");
    const drug = readOptionalString(formData, "drug");
    if (!diagnosisId && !drug) errors.diagnosisId = "Выберите диагноз или укажите препарат";
    const courseDays = readInt(formData, "courseDays");
    const courseError = numericRange(courseDays, { min: 0, max: 60, label: "Курс, дней" });
    if (courseError) errors.courseDays = courseError;
    const withdrawalDays = readInt(formData, "milkWithdrawalDays");
    const withdrawalError = numericRange(withdrawalDays, { min: 0, max: 60, label: "Ожидание молока, дней" });
    if (withdrawalError) errors.milkWithdrawalDays = withdrawalError;
    return {
      data: {
        animalId: animal.id,
        date,
        diagnosisId,
        drug,
        dose: readOptionalString(formData, "dose"),
        route: readOptionalString(formData, "route"),
        courseDays,
        milkWithdrawalDays: withdrawalDays,
        vetName: readOptionalString(formData, "vetName") ?? actor.fullName,
        note: readOptionalString(formData, "note"),
        linkStatus: "LINKED",
        source: "MANUAL",
      },
    };
  }

  if (entity === "VetEvent") {
    const type = readString(formData, "type") || "OTHER";
    if (!(VET_TYPES as readonly string[]).includes(type)) errors.type = "Недопустимый тип мероприятия";
    const result = readString(formData, "result") || "UNKNOWN";
    if (!VET_RESULTS.has(result)) errors.result = "Недопустимый результат";
    return {
      data: {
        animalId: animal.id,
        date,
        type,
        typeRaw: VET_TYPE_LABELS[type as VetType] ?? type,
        method: readOptionalString(formData, "method"),
        series: readOptionalString(formData, "series"),
        result,
        resultRaw: result === "POSITIVE" ? "положительно" : result === "NEGATIVE" ? "отрицательно" : null,
        linkStatus: "LINKED",
        source: "MANUAL",
      },
    };
  }

  if (entity === "Movement") {
    const toGroupId = readInt(formData, "toGroupId");
    if (!toGroupId) errors.toGroupId = "Выберите группу назначения";
    return {
      data: {
        animalId: animal.id,
        date,
        fromGroupId: animal.groupId,
        toGroupId,
        reason: readOptionalString(formData, "reason"),
        source: "MANUAL",
      },
      toGroupId,
    };
  }

  if (entity === "Disposal") {
    const kind = readString(formData, "kind") || "OTHER";
    if (!DISPOSAL_KINDS.has(kind)) errors.kind = "Недопустимый вид выбытия";
    const weight = readFloat(formData, "liveWeightKg");
    const weightError = numericRange(weight, { min: 0, max: 1500, label: "Живой вес" });
    if (weightError) errors.liveWeightKg = weightError;
    return {
      data: {
        animalId: animal.id,
        date,
        kind,
        kindRaw: DISPOSAL_KIND_LABELS[kind] ?? kind,
        reason: readOptionalString(formData, "reason"),
        liveWeightKg: weight,
        actNo: readOptionalString(formData, "actNo"),
        inventoryNo: animal.inventoryNo,
        source: "MANUAL",
      },
      disposalKind: kind,
    };
  }

  errors.entity = "Неизвестный тип события";
  return null;
}

// --- Динамические вызовы Prisma -------------------------------------------
// Форма и сущность приходят из FormData, поэтому делегат выбирается в switch.
// Такой код остаётся читаемым и не требует дублировать шесть почти одинаковых
// create/update-блоков.

async function createRecord(tx: Tx, entity: string, data: Record<string, unknown>) {
  switch (entity) {
    case "Insemination":
      return tx.insemination.create({ data: data as Prisma.InseminationUncheckedCreateInput });
    case "Calving":
      return tx.calving.create({ data: data as Prisma.CalvingUncheckedCreateInput });
    case "MilkTest":
      return tx.milkTest.create({ data: data as Prisma.MilkTestUncheckedCreateInput });
    case "MedicalRecord":
      return tx.medicalRecord.create({ data: data as Prisma.MedicalRecordUncheckedCreateInput });
    case "VetEvent":
      return tx.vetEvent.create({ data: data as Prisma.VetEventUncheckedCreateInput });
    case "Movement":
      return tx.movement.create({ data: data as Prisma.MovementUncheckedCreateInput });
    case "Disposal":
      return tx.disposal.create({ data: data as Prisma.DisposalUncheckedCreateInput });
    default:
      throw new Error(`Неизвестная сущность: ${entity}`);
  }
}

async function updateRecord(tx: Tx, entity: string, id: number, data: Record<string, unknown>) {
  switch (entity) {
    case "Insemination":
      return tx.insemination.update({ where: { id }, data: data as Prisma.InseminationUncheckedUpdateInput });
    case "Calving":
      return tx.calving.update({ where: { id }, data: data as Prisma.CalvingUncheckedUpdateInput });
    case "MilkTest":
      return tx.milkTest.update({ where: { id }, data: data as Prisma.MilkTestUncheckedUpdateInput });
    case "MedicalRecord":
      return tx.medicalRecord.update({ where: { id }, data: data as Prisma.MedicalRecordUncheckedUpdateInput });
    case "VetEvent":
      return tx.vetEvent.update({ where: { id }, data: data as Prisma.VetEventUncheckedUpdateInput });
    case "Movement":
      return tx.movement.update({ where: { id }, data: data as Prisma.MovementUncheckedUpdateInput });
    case "Disposal":
      return tx.disposal.update({ where: { id }, data: data as Prisma.DisposalUncheckedUpdateInput });
    default:
      throw new Error(`Неизвестная сущность: ${entity}`);
  }
}

async function deleteRecord(tx: Tx, entity: string, id: number) {
  switch (entity) {
    case "Insemination":
      return tx.insemination.delete({ where: { id } });
    case "Calving":
      return tx.calving.delete({ where: { id } });
    case "MilkTest":
      return tx.milkTest.delete({ where: { id } });
    case "MedicalRecord":
      return tx.medicalRecord.delete({ where: { id } });
    case "VetEvent":
      return tx.vetEvent.delete({ where: { id } });
    case "Movement":
      return tx.movement.delete({ where: { id } });
    case "Disposal":
      return tx.disposal.delete({ where: { id } });
    default:
      throw new Error(`Неизвестная сущность: ${entity}`);
  }
}

/**
 * movement может быть внесён задним числом. Текущая группа животного всегда
 * определяется последним перемещением по дате, а не последним кликом.
 */
async function syncAnimalGroup(tx: Tx, animalId: number) {
  const latest = await tx.movement.findFirst({
    where: { animalId, toGroupId: { not: null } },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: { toGroupId: true },
  });
  if (latest?.toGroupId) {
    await tx.animal.update({ where: { id: animalId }, data: { groupId: latest.toGroupId } });
  }
}

async function setDisposalStatus(tx: Tx, animalId: number, kind: string | null, hasDisposal: boolean) {
  const status = !hasDisposal
    ? "ACTIVE"
    : kind === "SALE"
      ? "SOLD"
      : kind === "CULLING"
        ? "CULLED"
        : kind === "DEATH"
          ? "DEAD"
          : "LEFT";
  await tx.animal.update({ where: { id: animalId }, data: { status } });
}

// --- CREATE ---------------------------------------------------------------

export async function createEventAction(
  _previous: EventActionState,
  formData: FormData,
): Promise<EventActionState> {
  const actor = await requireUser();
  const entity = readString(formData, "entity");
  const definition = visibleEntity(entity);
  if (!definition) return { ok: false, message: "Неизвестный тип события" };
  if (!can(actor.role, definition.entity, "create")) {
    return { ok: false, message: "У вашей роли нет права добавлять это событие" };
  }

  const errors: FieldErrors = {};
  const animal = await resolveAnimal(formData, errors);
  if (!animal) return { ok: false, message: "Проверьте животное", errors };

  const assignedError = assignedGroupError(actor, animal);
  if (assignedError) return { ok: false, message: assignedError, errors };

  if (entity === "Disposal" && animal.disposal) {
    return { ok: false, message: "У животного уже есть запись о выбытии" };
  }
  // Осеменение и отёл имеют смысл только для самок (пол в реестре может быть
  // не заполнен, поэтому запрещаем только явно мужских животных).
  if (["Insemination", "Calving"].includes(entity) && animal.sex === "MALE") {
    return { ok: false, message: "Событие репродукции нельзя внести быку/бычку" };
  }

  const payload = parsePayload(entity, formData, animal, actor, errors);
  if (!payload) return { ok: false, message: "Проверьте поля формы", errors };
  if (Object.keys(errors).length) return { ok: false, message: "Проверьте поля формы", errors };

  if (entity === "MilkTest") {
    const date = payload.data.date as Date;
    const exists = await prisma.milkTest.findFirst({
      where: { animalId: animal.id, date },
      select: { id: true },
    });
    if (exists) {
      return { ok: false, message: "Контрольная дойка за эту дату уже есть — откройте её в таймлайне" };
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const record = await createRecord(tx, entity, payload.data);
      const recordId = (record as { id: number }).id;

      if (entity === "Movement") {
        await syncAnimalGroup(tx, animal.id);
        await recomputeAnimalHealth(animal.id, tx);
      } else if (entity === "Disposal") {
        await setDisposalStatus(tx, animal.id, payload.disposalKind ?? null, true);
        await recomputeAnimalHealth(animal.id, tx);
      } else if (entity === "MedicalRecord") {
        await recomputeAnimalHealth(animal.id, tx);
      }

      await writeAudit(
        {
          actor,
          action: "CREATE",
          entity,
          entityId: recordId,
          animalId: animal.id,
          summary: recordSummary(entity, animal, `добавлено событие от ${dateToInput(payload.data.date as Date)}`),
          before: null,
          after: snapshotRecord(record as Record<string, unknown>),
        },
        tx,
      );
      return recordId;
    });

    revalidateEventPaths(animal);
    return { ok: true, message: `${entityLabel(entity)} добавлено. Запись № ${result}.` };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? `Не удалось сохранить: ${error.message}` : "Не удалось сохранить запись",
    };
  }
}

// --- UPDATE ---------------------------------------------------------------

async function recordAnimalId(entity: string, id: number): Promise<number | null> {
  switch (entity) {
    case "Insemination":
      return (await prisma.insemination.findUnique({ where: { id }, select: { animalId: true } }))?.animalId ?? null;
    case "Calving":
      return (await prisma.calving.findUnique({ where: { id }, select: { motherId: true } }))?.motherId ?? null;
    case "MilkTest":
      return (await prisma.milkTest.findUnique({ where: { id }, select: { animalId: true } }))?.animalId ?? null;
    case "MedicalRecord":
      return (await prisma.medicalRecord.findUnique({ where: { id }, select: { animalId: true } }))?.animalId ?? null;
    case "VetEvent":
      return (await prisma.vetEvent.findUnique({ where: { id }, select: { animalId: true } }))?.animalId ?? null;
    case "Movement":
      return (await prisma.movement.findUnique({ where: { id }, select: { animalId: true } }))?.animalId ?? null;
    case "Disposal":
      return (await prisma.disposal.findUnique({ where: { id }, select: { animalId: true } }))?.animalId ?? null;
    default:
      return null;
  }
}

async function currentRecord(entity: string, id: number): Promise<Record<string, unknown> | null> {
  switch (entity) {
    case "Insemination":
      return prisma.insemination.findUnique({ where: { id } });
    case "Calving":
      return prisma.calving.findUnique({ where: { id } });
    case "MilkTest":
      return prisma.milkTest.findUnique({ where: { id } });
    case "MedicalRecord":
      return prisma.medicalRecord.findUnique({ where: { id } });
    case "VetEvent":
      return prisma.vetEvent.findUnique({ where: { id } });
    case "Movement":
      return prisma.movement.findUnique({ where: { id } });
    case "Disposal":
      return prisma.disposal.findUnique({ where: { id } });
    default:
      return null;
  }
}

export async function updateEventAction(
  _previous: EventActionState,
  formData: FormData,
): Promise<EventActionState> {
  const actor = await requireUser();
  const entity = readString(formData, "entity");
  const id = readInt(formData, "id");
  const definition = visibleEntity(entity);
  if (!definition || !id) return { ok: false, message: "Некорректная запись" };
  if (!can(actor.role, definition.entity, "update")) {
    return { ok: false, message: "У вашей роли нет права изменять это событие" };
  }

  const animalId = await recordAnimalId(entity, id);
  if (!animalId) return { ok: false, message: "Событие не найдено" };
  const animal = await loadAnimal(animalId);
  if (!animal) return { ok: false, message: "Животное не найдено" };

  const assignedError = assignedGroupError(actor, animal);
  if (assignedError) return { ok: false, message: assignedError };

  const errors: FieldErrors = {};
  // Для выбытия дата самого события может совпадать с датой выбытия.
  const payload = parsePayload(entity, formData, animal, actor, errors);
  if (!payload) return { ok: false, message: "Проверьте поля формы", errors };
  if (Object.keys(errors).length) return { ok: false, message: "Проверьте поля формы", errors };

  const before = await currentRecord(entity, id);
  if (!before) return { ok: false, message: "Событие не найдено" };

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await updateRecord(tx, entity, id, payload.data);

      if (entity === "Movement") {
        await syncAnimalGroup(tx, animal.id);
        await recomputeAnimalHealth(animal.id, tx);
      } else if (entity === "Disposal") {
        await setDisposalStatus(tx, animal.id, payload.disposalKind ?? null, true);
        await recomputeAnimalHealth(animal.id, tx);
      } else if (entity === "MedicalRecord") {
        await recomputeAnimalHealth(animal.id, tx);
      }

      await writeAudit(
        {
          actor,
          action: "UPDATE",
          entity,
          entityId: id,
          animalId: animal.id,
          summary: recordSummary(entity, animal, "изменено событие"),
          before: snapshotRecord(before),
          after: snapshotRecord(updated as Record<string, unknown>),
        },
        tx,
      );
    });

    revalidateEventPaths(animal);
    return { ok: true, message: `${entityLabel(entity)} обновлено.` };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? `Не удалось изменить: ${error.message}` : "Не удалось изменить запись",
    };
  }
}

// --- DELETE ---------------------------------------------------------------

export async function deleteEventAction(formData: FormData): Promise<void> {
  const actor = await requireUser();
  const entity = readString(formData, "entity");
  const id = readInt(formData, "id");
  const definition = visibleEntity(entity);
  if (!definition || !id) return;
  if (!can(actor.role, definition.entity, "delete")) return;

  const animalId = await recordAnimalId(entity, id);
  if (!animalId) return;
  const animal = await loadAnimal(animalId);
  if (!animal) return;

  const before = await currentRecord(entity, id);
  if (!before) return;

  await prisma.$transaction(async (tx) => {
    await deleteRecord(tx, entity, id);
    if (entity === "Movement") {
      await syncAnimalGroup(tx, animal.id);
      await recomputeAnimalHealth(animal.id, tx);
    } else if (entity === "Disposal") {
      await setDisposalStatus(tx, animal.id, null, false);
      await recomputeAnimalHealth(animal.id, tx);
    } else if (entity === "MedicalRecord") {
      await recomputeAnimalHealth(animal.id, tx);
    }
    await writeAudit(
      {
        actor,
        action: "DELETE",
        entity,
        entityId: id,
        animalId: animal.id,
        summary: recordSummary(entity, animal, "удалено руководителем"),
        before: snapshotRecord(before),
        after: null,
      },
      tx,
    );
  });

  revalidateEventPaths(animal);
}
