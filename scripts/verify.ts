import { PrismaClient } from "@prisma/client";

/**
 * Небольшой smoke-тест витрины. Запуск: npx tsx scripts/verify.ts
 * Полезен после импорта: проверяет, что ключевые агрегаты не пустые и
 * совпадают с ожидаемым порядком величин.
 */
const db = new PrismaClient();

const animals = await db.animal.count();
const registry = await db.animal.count({ where: { inRegistry: true } });
const active = await db.animal.count({ where: { inRegistry: true, status: "ACTIVE" } });
const events = await Promise.all([
  db.insemination.count(),
  db.calving.count(),
  db.milkTest.count(),
  db.medicalRecord.count(),
  db.vetEvent.count(),
  db.movement.count(),
  db.disposal.count(),
]);

const checks: Array<[string, boolean]> = [
  ["Животных больше 2 000", animals > 2000],
  ["Реестр больше 2 000", registry > 2000],
  ["Активных больше 1 000", active > 1000],
  ["Событий больше 70 000", events.reduce((sum, value) => sum + value, 0) > 70000],
  ["Осеменений больше 6 000", events[0] > 6000],
];

console.log({ animals, registry, active, events });
let failed = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}`);
  if (!ok) failed += 1;
}

await db.$disconnect();
if (failed) process.exit(1);
