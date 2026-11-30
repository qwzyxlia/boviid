import { prisma } from "@/lib/prisma";
import type { Entity } from "@/lib/roles";
import { dateToInput } from "@/lib/validation";

export interface EditableEvent {
  entity: Entity;
  id: number;
  animalId: number;
  animalInventoryNo: number;
  values: Record<string, string>;
}

/**
 * Достаёт запись для заполнения формы редактирования. Даты возвращаются в
 * формате YYYY-MM-DD для <input type="date">; числа — строками.
 */
export async function getEditableEvent(entity: string, id: number): Promise<EditableEvent | null> {
  const num = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

  switch (entity) {
    case "Insemination": {
      const row = await prisma.insemination.findUnique({ where: { id } });
      if (!row) return null;
      return {
        entity,
        id,
        animalId: row.animalId,
        animalInventoryNo: (await prisma.animal.findUnique({ where: { id: row.animalId }, select: { inventoryNo: true } }))?.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          bullId: num(row.bullId),
          sexedSemen: row.sexedSemen ? "1" : "",
          technician: row.technician ?? "",
          heatDetection: row.heatDetection ?? "",
          ultrasoundDate: dateToInput(row.ultrasoundDate),
          result: row.result,
        },
      };
    }
    case "Calving": {
      const row = await prisma.calving.findUnique({ where: { id } });
      if (!row) return null;
      return {
        entity,
        id,
        animalId: row.motherId,
        animalInventoryNo: (await prisma.animal.findUnique({ where: { id: row.motherId }, select: { inventoryNo: true } }))?.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          lactationNo: num(row.lactationNo),
          course: row.course ?? "UNKNOWN",
          calfSex: row.calfSex ?? "UNKNOWN",
          calfWeightKg: num(row.calfWeightKg),
          calfInventoryNo: num(row.calfInventoryNo),
          notes: row.notes ?? "",
        },
      };
    }
    case "MilkTest": {
      const row = await prisma.milkTest.findUnique({ where: { id } });
      if (!row) return null;
      return {
        entity,
        id,
        animalId: row.animalId,
        animalInventoryNo: (await prisma.animal.findUnique({ where: { id: row.animalId }, select: { inventoryNo: true } }))?.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          milkKg: num(row.milkKg),
          fatPct: num(row.fatPct),
          proteinPct: num(row.proteinPct),
          scc: num(row.scc),
          dim: num(row.dim),
        },
      };
    }
    case "MedicalRecord": {
      const row = await prisma.medicalRecord.findUnique({ where: { id } });
      if (!row) return null;
      const animalId = row.animalId ?? 0;
      return {
        entity,
        id,
        animalId,
        animalInventoryNo:
          (await prisma.animal.findUnique({ where: { id: animalId }, select: { inventoryNo: true } }))?.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          diagnosisId: num(row.diagnosisId),
          drug: row.drug ?? "",
          dose: row.dose ?? "",
          route: row.route ?? "",
          courseDays: num(row.courseDays),
          milkWithdrawalDays: num(row.milkWithdrawalDays),
          vetName: row.vetName ?? "",
          note: row.note ?? "",
        },
      };
    }
    case "VetEvent": {
      const row = await prisma.vetEvent.findUnique({ where: { id } });
      if (!row) return null;
      const animalId = row.animalId ?? 0;
      return {
        entity,
        id,
        animalId,
        animalInventoryNo:
          (await prisma.animal.findUnique({ where: { id: animalId }, select: { inventoryNo: true } }))?.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          type: row.type,
          method: row.method ?? "",
          series: row.series ?? "",
          result: row.result,
        },
      };
    }
    case "Movement": {
      const row = await prisma.movement.findUnique({ where: { id } });
      if (!row) return null;
      return {
        entity,
        id,
        animalId: row.animalId,
        animalInventoryNo: (await prisma.animal.findUnique({ where: { id: row.animalId }, select: { inventoryNo: true } }))?.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          toGroupId: num(row.toGroupId),
          reason: row.reason ?? "",
        },
      };
    }
    case "Disposal": {
      const row = await prisma.disposal.findUnique({ where: { id } });
      if (!row) return null;
      return {
        entity,
        id,
        animalId: row.animalId,
        animalInventoryNo: row.inventoryNo ?? 0,
        values: {
          date: dateToInput(row.date),
          kind: row.kind ?? "OTHER",
          reason: row.reason ?? "",
          liveWeightKg: num(row.liveWeightKg),
          actNo: row.actNo ?? "",
        },
      };
    }
    default:
      return null;
  }
}
