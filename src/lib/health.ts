import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, daysBetween } from "@/lib/format";

/**
 * Бизнес-правило: оперативный статус животного выводится из фактов, а не
 * вводится вручную.
 *
 *  - есть выбытие → DISPOSED;
 *  - группа «Карантин» → QUARANTINE;
 *  - группа «Госпиталь» → TREATMENT;
 *  - действующий курс лечения или срок ожидания молока → TREATMENT;
 *  - лечение завершилось менее 14 дней назад → SICK (наблюдение);
 *  - иначе HEALTHY.
 *
 * Заодно пересчитывается milkWithdrawalUntil: дата лечения + курс + срок
 * ожидания. Именно это поле видит оператор, чтобы не отправить молоко на
 * реализацию раньше срока. Источник: ветжурнал (MedicalRecord), группы и
 * выбытие животного.
 */
export async function recomputeAnimalHealth(animalId: number, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

  const animal = await tx.animal.findUnique({
    where: { id: animalId },
    select: {
      id: true,
      group: { select: { category: true } },
      disposal: { select: { id: true } },
      medicalRecords: {
        orderBy: { date: "desc" },
        take: 12,
        select: {
          date: true,
          courseDays: true,
          milkWithdrawalDays: true,
        },
      },
    },
  });
  if (!animal) return;

  let withdrawalUntil: Date | null = null;
  let treatmentUntil: Date | null = null;
  for (const record of animal.medicalRecords) {
    const courseEnd = addDays(record.date, record.courseDays ?? 0);
    const withdrawalEnd = addDays(courseEnd, record.milkWithdrawalDays ?? 0);
    if (!treatmentUntil || courseEnd > treatmentUntil) treatmentUntil = courseEnd;
    if (!withdrawalUntil || withdrawalEnd > withdrawalUntil) withdrawalUntil = withdrawalEnd;
  }

  const activeWithdrawal = withdrawalUntil && daysBetween(todayUtc, withdrawalUntil) >= 0;
  const activeTreatment = treatmentUntil && daysBetween(todayUtc, treatmentUntil) >= 0;
  const latest = animal.medicalRecords[0] ?? null;
  const observation = latest && daysBetween(latest.date, todayUtc) <= 14;

  let healthStatus = "HEALTHY";
  if (animal.disposal) healthStatus = "DISPOSED";
  else if (animal.group?.category === "QUARANTINE") healthStatus = "QUARANTINE";
  else if (animal.group?.category === "HOSPITAL") healthStatus = "TREATMENT";
  else if (activeTreatment || activeWithdrawal) healthStatus = "TREATMENT";
  else if (observation) healthStatus = "SICK";

  await tx.animal.update({
    where: { id: animalId },
    data: {
      healthStatus,
      milkWithdrawalDays: activeWithdrawal ? latest?.milkWithdrawalDays ?? null : null,
      milkWithdrawalUntil: activeWithdrawal ? withdrawalUntil : null,
    },
  });
}
