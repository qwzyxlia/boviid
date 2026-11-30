import { prisma } from "@/lib/prisma";
import { ANIMAL_STATUS } from "@/lib/domain";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

export interface AnimalOption {
  id: number;
  inventoryNo: number;
  name: string | null;
  groupName: string | null;
  sex: string | null;
  healthStatus: string;
}

export interface FormOptions {
  animals: AnimalOption[];
  groups: Array<{ id: number; name: string; category: string }>;
  bulls: Array<{ id: number; code: string; name: string | null }>;
  diagnoses: Array<{ id: number; name: string; category: string }>;
  drugs: string[];
  vets: string[];
}

/**
 * Справочники для форм. Животные ограничены активным поголовьем — вносить
 * события в проданное или погибшее животное через операционный интерфейс
 * нельзя (для исторических правок есть импорт/руководитель).
 */
export async function getFormOptions(assignedGroupId?: number | null): Promise<FormOptions> {
  const [animals, groups, bulls, diagnoses, drugRows, vetRows] = await Promise.all([
    prisma.animal.findMany({
      where: {
        status: ANIMAL_STATUS.ACTIVE,
        ...(assignedGroupId ? { groupId: assignedGroupId } : {}),
      },
      orderBy: [{ inventoryNo: "asc" }, { id: "asc" }],
      select: {
        id: true,
        inventoryNo: true,
        name: true,
        sex: true,
        healthStatus: true,
        group: { select: { name: true } },
      },
    }),
    prisma.herdGroup.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, category: true },
    }),
    prisma.bull.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.diagnosis.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, category: true },
    }),
    prisma.medicalRecord.groupBy({
      by: ["drug"],
      where: { drug: { not: null } },
      _count: true,
    }),
    prisma.medicalRecord.groupBy({
      by: ["vetName"],
      where: { vetName: { not: null } },
      _count: true,
    }),
  ]);

  const drugs = drugRows
    .map((row) => row.drug)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => a.localeCompare(b, "ru"))
    .slice(0, 150);

  return {
    animals: animals.map((animal) => ({
      id: animal.id,
      inventoryNo: animal.inventoryNo,
      name: animal.name,
      groupName: animal.group?.name ?? null,
      sex: animal.sex,
      healthStatus: animal.healthStatus,
    })),
    groups,
    bulls,
    diagnoses,
    drugs,
    vets: vetRows
      .map((row) => row.vetName)
      .filter((value): value is string => Boolean(value))
      .slice(0, 50),
  };
}

/** Подписи для <select> с животными: «№ 1001 · Thea · Раздой». */
export function animalLabel(animal: AnimalOption): string {
  const parts = [`№ ${animal.inventoryNo}`, animal.name ?? "без клички", animal.groupName ?? "без группы"];
  return parts.join(" · ");
}
