/**
 * Импорт исходного Excel-файла кейса №1 в нормализованную БД BoviID.
 *
 * Запуск:
 *   npm run import
 *   npm run import -- --file "C:\path\to\file.xlsx"
 *
 * Скрипт идемпотентен: перед загрузкой очищает витрину. Все решения по
 * «грязным» данным (переиспользованные инвентарные номера, разные форматы дат,
 * имена вместо номеров в ветжурнале) фиксируются в DataQualityIssue, чтобы их
 * можно было показать на дашборде, а не молча потерять.
 */

import { PrismaClient, Prisma } from "@prisma/client";
import * as XLSX from "xlsx";
import fs from "node:fs";
import path from "node:path";
import { addDays } from "../src/lib/format";
import { recomputeAnimalHealth } from "../src/lib/health";
import {
  ANIMAL_STATUS,
  type AnimalSex,
  type AnimalStatus,
  type GroupRule,
  inzhDigits,
  normalizeBreed,
  normalizeCalvingCourse,
  normalizeDiagnosis,
  normalizeDisposalKind,
  normalizeGroup,
  normalizeInzh,
  normalizeSex,
  normalizeStatus,
  normalizeVetResult,
  normalizeVetType,
  text,
  VET_TYPE_LABELS,
  type VetType,
} from "../src/lib/domain";

const prisma = new PrismaClient();

type Row = Record<string, string | number | Date | null | undefined>;

interface Seed {
  id: number;
  inventoryNo: number;
  inzh: string | null;
  inzhDigits: string | null;
  name: string | null;
  nameLower: string | null;
  sex: AnimalSex;
  breedName: string | null;
  breedRaw: string | null;
  groupName: string | null;
  groupRaw: string | null;
  status: AnimalStatus;
  birthDate: Date | null;
  arrivalDate: Date | null;
  origin: string | null;
  originCountryNo: string | null;
  motherSeedId: number | null;
  motherRaw: string | null;
  fatherBullId: number | null;
  fatherRaw: string | null;
  inRegistry: boolean;
  notes: string | null;
  disposalDate: Date | null;
  disposalRow: Row | null;
  seedOrigin: "registry" | "calving" | "disposal" | "movement";
}

interface IssueDraft {
  severity: "INFO" | "WARNING" | "ERROR";
  category: string;
  entity: string;
  recordRef: string | null;
  message: string;
  animalId: number | null;
}

// ---------------------------------------------------------------------------
// 1. Аргументы и чтение Excel
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const fileFlag = args.indexOf("--file");
const sourcePath = path.resolve(
  fileFlag >= 0 && args[fileFlag + 1] ? args[fileFlag + 1] : "data/case-1-source.xlsx",
);

if (!fs.existsSync(sourcePath)) {
  console.error(`\nФайл не найден: ${sourcePath}`);
  console.error("Укажите путь: npm run import -- --file \"C:\\path\\to\\file.xlsx\"\n");
  process.exit(1);
}

console.log(`\nBoviID · импорт ${sourcePath}`);
const workbook = XLSX.read(fs.readFileSync(sourcePath), { cellDates: true, type: "buffer" });

function readSheet(name: string): Row[] {
  const sheet = workbook.Sheets[name];
  if (!sheet) throw new Error(`В файле нет листа «${name}»`);
  const rows = XLSX.utils.sheet_to_json<Row>(sheet, { defval: null, raw: true });
  return rows.filter((row) => Object.values(row).some((value) => value !== null && value !== ""));
}

const registryRows = readSheet("Реестр");
const inseminationRows = readSheet("Осеменения");
const calvingRows = readSheet("Отёлы");
const milkRows = readSheet("Контрольные дойки");
const medicalRows = readSheet("Ветжурнал");
const vetEventRows = readSheet("Ветмероприятия");
const movementRows = readSheet("Перемещения");
const disposalRows = readSheet("Выбытие");
const bullRows = readSheet("Быки");

console.log(
  `  листов прочитано: 10, строк: ${(
    registryRows.length +
    inseminationRows.length +
    calvingRows.length +
    milkRows.length +
    medicalRows.length +
    vetEventRows.length +
    movementRows.length +
    disposalRows.length +
    bullRows.length
  ).toLocaleString("ru-RU")}`,
);

// ---------------------------------------------------------------------------
// 2. Парсинг значений
// ---------------------------------------------------------------------------

/**
 * Excel отдаёт часть дат как Date со временем 18:59:27 UTC — это артефакт
 * часового пояса Казахстана (UTC+5) при конвертации числового формата.
 * Прибавляем 6 часов и берём календарную дату по UTC: и «18:59», и обычная
 * полночь дают правильный день. Строки dd.mm.yy / dd.mm.yyyy / dd/mm/yyyy
 * разбираем вручную, иначе JS прочитает 05.09 как 9 мая.
 */
function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const shifted = new Date(value.getTime() + 6 * 60 * 60 * 1000);
    return new Date(
      Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()),
    );
  }

  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return null;
    return new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d));
  }

  const source = String(value).trim();

  const iso = source.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?)?/,
  );
  if (iso) {
    const [, year, month, day, hours] = iso;
    if (hours !== undefined && Number(hours) >= 12) {
      // Тот же артефакт, если дата пришла строкой.
      return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + 1));
    }
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  }

  const dotted = source.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (dotted) {
    let year = Number(dotted[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    return new Date(Date.UTC(year, Number(dotted[2]) - 1, Number(dotted[1])));
  }

  return null;
}

function toInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? Math.trunc(value) : null;
  const digits = String(value).replace(/[^\d-]/g, "");
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function toFloat(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const normalized = String(value).replace(/\s/g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const issues: IssueDraft[] = [];

function issue(input: IssueDraft) {
  issues.push(input);
}

// ---------------------------------------------------------------------------
// 3. Справочники
// ---------------------------------------------------------------------------

const breedRules = new Map<string, string>(); // canonical name -> name
const groupRules = new Map<string, GroupRule>();
const bullIdByCode = new Map<string, number>();
const bullIdByName = new Map<string, number>();

function registerBreed(raw: unknown): string | null {
  const name = normalizeBreed(raw);
  if (!name) return null;
  breedRules.set(name, name);
  return name;
}

function registerGroup(raw: unknown): string | null {
  const rule = normalizeGroup(raw);
  if (!rule) return null;
  groupRules.set(rule.name, rule);
  return rule.name;
}

// Порода и группа из реестра.
for (const row of registryRows) {
  registerBreed(row["Порода"]);
  registerGroup(row["Группа"]);
}
// Группы встречаются только в перемещениях («Родильное», «Карантин» и т.п.).
for (const row of movementRows) {
  registerGroup(row["Откуда"]);
  registerGroup(row["Куда"]);
}

console.log("  очистка предыдущей витрины…");
await prisma.dataQualityIssue.deleteMany();
await prisma.disposal.deleteMany();
await prisma.movement.deleteMany();
await prisma.vetEvent.deleteMany();
await prisma.medicalRecord.deleteMany();
await prisma.milkTest.deleteMany();
await prisma.calving.deleteMany();
await prisma.insemination.deleteMany();
await prisma.animal.deleteMany();
await prisma.diagnosis.deleteMany();
await prisma.bull.deleteMany();
await prisma.herdGroup.deleteMany();
await prisma.breed.deleteMany();
await prisma.importRun.deleteMany();

const importRun = await prisma.importRun.create({
  data: {
    sourceFile: path.basename(sourcePath),
    rowsRead:
      registryRows.length +
      inseminationRows.length +
      calvingRows.length +
      milkRows.length +
      medicalRows.length +
      vetEventRows.length +
      movementRows.length +
      disposalRows.length +
      bullRows.length,
    startedAt: new Date(),
  },
});

// Быки нужны до создания животных: на них ссылается поле «Отец».
for (const row of bullRows) {
  const code = text(row["Код"]).toUpperCase();
  if (!code) continue;
  const bull = await prisma.bull.create({
    data: {
      code,
      name: text(row["Кличка"]) || null,
      breed: text(row["Порода"]) || null,
      supplier: text(row["Поставщик"]) || null,
      country: text(row["Страна"]) || null,
    },
  });
  bullIdByCode.set(code, bull.id);
  if (bull.name) bullIdByName.set(bull.name.toLowerCase(), bull.id);
}

/**
 * В «Осеменениях» бык записан то кодом, то кличкой, то строкой
 * «Rinaldo 011HO14592». Ищем точное совпадение, затем вхождение кода/клички.
 */
function resolveBull(raw: unknown): number | null {
  const value = text(raw).toUpperCase();
  if (!value) return null;
  if (bullIdByCode.has(value)) return bullIdByCode.get(value)!;
  const byName = bullIdByName.get(value.toLowerCase());
  if (byName) return byName;
  for (const [code, id] of bullIdByCode) {
    if (value.includes(code)) return id;
  }
  for (const [name, id] of bullIdByName) {
    if (value.includes(name.toUpperCase())) return id;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 4. Формирование животных (Seed)
// ---------------------------------------------------------------------------

const seeds: Seed[] = [];
const seedsByInv = new Map<number, Seed[]>();
const seedsByName = new Map<string, Seed[]>();
let nextSeedId = 0;

function createSeed(input: Partial<Seed> & { inventoryNo: number }): Seed {
  const seed: Seed = {
    id: ++nextSeedId,
    inventoryNo: input.inventoryNo,
    inzh: input.inzh ?? null,
    inzhDigits: input.inzhDigits ?? (inzhDigits(input.inzh) ?? null),
    name: input.name ?? null,
    nameLower: input.name ? input.name.toLowerCase().replace(/ё/g, "е") : null,
    sex: input.sex ?? "UNKNOWN",
    breedName: input.breedName ?? null,
    breedRaw: input.breedRaw ?? null,
    groupName: input.groupName ?? null,
    groupRaw: input.groupRaw ?? null,
    status: input.status ?? "UNKNOWN",
    birthDate: input.birthDate ?? null,
    arrivalDate: input.arrivalDate ?? null,
    origin: input.origin ?? null,
    originCountryNo: input.originCountryNo ?? null,
    motherSeedId: input.motherSeedId ?? null,
    motherRaw: input.motherRaw ?? null,
    fatherBullId: input.fatherBullId ?? null,
    fatherRaw: input.fatherRaw ?? null,
    inRegistry: input.inRegistry ?? false,
    notes: input.notes ?? null,
    disposalDate: input.disposalDate ?? null,
    disposalRow: input.disposalRow ?? null,
    seedOrigin: input.seedOrigin ?? "registry",
  };

  seeds.push(seed);
  const byInv = seedsByInv.get(seed.inventoryNo) ?? [];
  byInv.push(seed);
  seedsByInv.set(seed.inventoryNo, byInv);
  if (seed.nameLower) {
    const byName = seedsByName.get(seed.nameLower) ?? [];
    byName.push(seed);
    seedsByName.set(seed.nameLower, byName);
  }
  return seed;
}

function lifespanIncludes(seed: Seed, date: Date, toleranceDays = 30): boolean {
  if (seed.birthDate && seed.birthDate.getTime() > date.getTime() + 7 * 86_400_000) return false;
  if (seed.disposalDate && date.getTime() > addDays(seed.disposalDate, toleranceDays).getTime()) {
    return false;
  }
  return true;
}

interface ResolveOptions {
  femaleOnly?: boolean;
  minAgeDays?: number;
}

/**
 * Ключевая функция связывания. Инвентарный номер не уникален, поэтому среди
 * всех особей с этим номером выбираем ту, которая:
 *  1) уже родилась к дате события (и, по возможности, ещё не выбыла);
 *  2) для половых признаков — женского пола;
 *  3) ближайшую по дате рождения (самую молодую из подходящих).
 */
function resolveSeed(
  inventoryNo: number | null,
  date: Date,
  options: ResolveOptions = {},
): { seed: Seed; outsideLifespan: boolean } | null {
  if (!inventoryNo) return null;
  const candidates = seedsByInv.get(inventoryNo) ?? [];
  if (!candidates.length) return null;

  const minAge = options.minAgeDays ?? 0;
  const ageOk = candidates.filter((seed) => {
    if (!seed.birthDate) return true;
    return addDays(seed.birthDate, minAge).getTime() <= date.getTime() + 7 * 86_400_000;
  });

  const alive = ageOk.filter((seed) => lifespanIncludes(seed, date, 45));
  let pool = alive.length ? alive : ageOk.length ? ageOk : candidates;

  if (options.femaleOnly) {
    const females = pool.filter((seed) => seed.sex === "FEMALE");
    if (females.length) pool = females;
  }

  const chosen = [...pool].sort((a, b) => {
    const aBirth = a.birthDate?.getTime() ?? 0;
    const bBirth = b.birthDate?.getTime() ?? 0;
    return bBirth - aBirth;
  })[0];

  return {
    seed: chosen,
    outsideLifespan: !lifespanIncludes(chosen, date, 45),
  };
}

const eventOutsideLifespan = {
  inseminations: 0,
  milk: 0,
  medical: 0,
  movements: 0,
  vetEvents: 0,
};

// --- 4.1. Реестр -----------------------------------------------------------

let registryAnimals = 0;
for (const row of registryRows) {
  const inventoryNo = toInt(row["Инв. №"]);
  if (!inventoryNo) continue;

  const name = text(row["Кличка"]) || null;
  const groupRule = normalizeGroup(row["Группа"]);
  const breedName = registerBreed(row["Порода"]);
  const inzh = normalizeInzh(row["ИНЖ"]);

  createSeed({
    inventoryNo,
    inzh,
    inzhDigits: inzhDigits(row["ИНЖ"]),
    name,
    sex: normalizeSex(row["Пол"]),
    breedName,
    breedRaw: text(row["Порода"]) || null,
    groupName: groupRule?.name ?? null,
    groupRaw: text(row["Группа"]) || null,
    status: normalizeStatus(row["Статус"]),
    birthDate: parseDate(row["Дата рождения"]),
    arrivalDate: parseDate(row["Дата поступления"]),
    origin: text(row["Происхождение"]) || null,
    originCountryNo: text(row["Номер страны происхождения"]) || null,
    motherRaw: text(row["Мать"]) || null,
    fatherRaw: text(row["Отец"]) || null,
    notes: text(row["Примечание"]) || null,
    inRegistry: true,
    seedOrigin: "registry",
  });
  registryAnimals += 1;
}

// --- 4.2. Отёлы: создаём телят, которых нет в реестре ---------------------

interface CalvingDraft {
  motherId: number;
  date: Date;
  lactationNo: number | null;
  course: string;
  calfSex: AnimalSex;
  calfWeightKg: number | null;
  calfInventoryNo: number | null;
  calfAnimalId: number | null;
  notes: string | null;
}

const calvings: CalvingDraft[] = [];

function findSeedForCalf(inventoryNo: number, date: Date): Seed | null {
  const candidates = seedsByInv.get(inventoryNo) ?? [];
  if (!candidates.length) return null;
  const close = candidates
    .filter((seed) => seed.birthDate && Math.abs(seed.birthDate.getTime() - date.getTime()) <= 90 * 86_400_000)
    .sort(
      (a, b) =>
        Math.abs(a.birthDate!.getTime() - date.getTime()) -
        Math.abs(b.birthDate!.getTime() - date.getTime()),
    );
  return close[0] ?? null;
}

for (const row of calvingRows) {
  const date = parseDate(row["Дата отёла"]);
  const motherInventory = toInt(row["Инв. № коровы"]);
  if (!date || !motherInventory) continue;

  const mother = resolveSeed(motherInventory, date, { femaleOnly: true, minAgeDays: 270 });
  if (!mother) {
    issue({
      severity: "ERROR",
      category: "CALVING_WITHOUT_MOTHER",
      entity: "Calving",
      recordRef: iso(date),
      message: `Отёл от ${iso(date)}: корова с инв. № ${motherInventory} не найдена`,
      animalId: null,
    });
    continue;
  }

  const calfInventory = toInt(row["Инв. № телёнка"]);
  const calfSex = normalizeSex(row["Пол телёнка"]);
  let calfSeed: Seed | null = null;

  if (calfInventory) {
    calfSeed = findSeedForCalf(calfInventory, date);
    if (!calfSeed) {
      calfSeed = createSeed({
        inventoryNo: calfInventory,
        birthDate: date,
        sex: calfSex,
        status: ANIMAL_STATUS.UNKNOWN,
        inRegistry: false,
        notes: "Карточка восстановлена из журнала отёлов: в реестре животного нет",
        seedOrigin: "calving",
      });
      issue({
        severity: "INFO",
        category: "ANIMAL_OUTSIDE_REGISTRY",
        entity: "Animal",
        recordRef: String(calfInventory),
        message: `Телёнок ${calfInventory} есть в отёлах, но отсутствует в реестре — создана восстановленная карточка`,
        animalId: calfSeed.id,
      });
    }
    // Связь «мать → телёнок» из отёла надёжнее, чем поле «Мать» в реестре.
    if (!calfSeed.motherSeedId) calfSeed.motherSeedId = mother.seed.id;
    if (calfSeed.sex === "UNKNOWN") calfSeed.sex = calfSex;
  }

  calvings.push({
    motherId: mother.seed.id,
    date,
    lactationNo: toInt(row["№ лактации"]),
    course: normalizeCalvingCourse(row["Ход отёла"]),
    calfSex,
    calfWeightKg: toFloat(row["Вес телёнка, кг"]),
    calfInventoryNo: calfInventory,
    calfAnimalId: calfSeed?.id ?? null,
    notes: text(row["Примечание"]) || null,
  });
}

// --- 4.3. Выбытие: фиксируем дату выбытия и создаём отсутствующих ---------

function statusFromDisposal(kind: "SALE" | "CULLING" | "DEATH" | "OTHER"): AnimalStatus {
  if (kind === "DEATH") return ANIMAL_STATUS.DEAD;
  if (kind === "CULLING") return ANIMAL_STATUS.CULLED;
  if (kind === "SALE") return ANIMAL_STATUS.SOLD;
  return ANIMAL_STATUS.LEFT;
}

const disposals: Array<{
  animalId: number;
  date: Date;
  inzh: string | null;
  inventoryNo: number | null;
  kind: string;
  kindRaw: string | null;
  reason: string | null;
  liveWeightKg: number | null;
  actNo: string | null;
}> = [];
const disposalByAnimal = new Map<number, number>();

for (const row of disposalRows) {
  const date = parseDate(row["Дата"]);
  const inventoryNo = toInt(row["Инв. №"]);
  if (!date || !inventoryNo) continue;

  const kind = normalizeDisposalKind(row["Вид выбытия"]);
  let resolved = resolveSeed(inventoryNo, date);
  let seed = resolved?.seed ?? null;

  if (!seed) {
    seed = createSeed({
      inventoryNo,
      inzh: normalizeInzh(row["ИНЖ"]),
      inzhDigits: inzhDigits(row["ИНЖ"]),
      status: statusFromDisposal(kind),
      inRegistry: false,
      notes: "Карточка восстановлена из журнала выбытия: в реестре животного нет",
      seedOrigin: "disposal",
      disposalDate: date,
    });
    issue({
      severity: "INFO",
      category: "ANIMAL_OUTSIDE_REGISTRY",
      entity: "Animal",
      recordRef: String(inventoryNo),
      message: `Животное ${inventoryNo} есть в выбытии, но отсутствует в реестре — создана восстановленная карточка`,
      animalId: seed.id,
    });
  }

  // Если у номера несколько особей, дата выбытия должна попасть в нужную.
  if (!seed.disposalDate || date.getTime() < seed.disposalDate.getTime()) {
    seed.disposalDate = date;
    seed.disposalRow = row;
  }
  seed.status = statusFromDisposal(kind);

  const draft = {
    animalId: seed.id,
    date,
    inzh: normalizeInzh(row["ИНЖ"]),
    inventoryNo,
    kind,
    kindRaw: text(row["Вид выбытия"]) || null,
    reason: text(row["Причина"]) || null,
    liveWeightKg: toFloat(row["Живой вес, кг"]),
    actNo: text(row["Акт №"]) || null,
  };

  const existingIndex = disposalByAnimal.get(seed.id);
  if (existingIndex !== undefined) {
    if (date.getTime() < disposals[existingIndex].date.getTime()) {
      disposals[existingIndex] = draft;
    }
  } else {
    disposalByAnimal.set(seed.id, disposals.length);
    disposals.push(draft);
  }
}

// --- 4.4. Перемещения: обнаруживаем животных вне реестра -------------------

for (const row of movementRows) {
  const inventoryNo = toInt(row["Инв. №"]);
  const date = parseDate(row["Дата"]);
  if (!inventoryNo || !date) continue;
  if (seedsByInv.has(inventoryNo)) continue;

  const reason = text(row["Основание"]).toLowerCase();
  const isBirth = reason.includes("рождение") || !text(row["Откуда"]);

  const seed = createSeed({
    inventoryNo,
    birthDate: isBirth ? date : null,
    status: ANIMAL_STATUS.UNKNOWN,
    inRegistry: false,
    groupName: registerGroup(row["Куда"]),
    groupRaw: text(row["Куда"]) || null,
    notes: "Карточка восстановлена из журнала перемещений: в реестре животного нет",
    seedOrigin: "movement",
  });
  issue({
    severity: "INFO",
    category: "ANIMAL_OUTSIDE_REGISTRY",
    entity: "Animal",
    recordRef: String(inventoryNo),
    message: `Животное ${inventoryNo} есть в перемещениях, но отсутствует в реестре — создана восстановленная карточка`,
    animalId: seed.id,
  });
}

// --- 4.5. Происхождение ----------------------------------------------------

for (const seed of seeds) {
  // Мать из реестра: ищем более старшую особь с тем же инвентарным номером.
  if (!seed.motherSeedId && seed.motherRaw && seed.birthDate) {
    const motherInventory = toInt(seed.motherRaw);
    if (motherInventory) {
      const candidates = (seedsByInv.get(motherInventory) ?? [])
        .filter(
          (candidate) =>
            candidate.id !== seed.id &&
            candidate.birthDate &&
            candidate.birthDate.getTime() < seed.birthDate!.getTime() - 250 * 86_400_000,
        )
        .sort((a, b) => (b.birthDate?.getTime() ?? 0) - (a.birthDate?.getTime() ?? 0));
      if (candidates[0]) seed.motherSeedId = candidates[0].id;
    }
  }

  if (seed.fatherRaw) {
    seed.fatherBullId = resolveBull(seed.fatherRaw);
  }
}

// ---------------------------------------------------------------------------
// 5. Запись справочников и животных
// ---------------------------------------------------------------------------

const breedIdByName = new Map<string, number>();
for (const name of breedRules.keys()) {
  const breed = await prisma.breed.create({ data: { name } });
  breedIdByName.set(name, breed.id);
}

const groupIdByName = new Map<string, number>();
for (const rule of groupRules.values()) {
  const group = await prisma.herdGroup.create({
    data: { name: rule.name, category: rule.category, sortOrder: rule.sortOrder },
  });
  groupIdByName.set(rule.name, group.id);
}

console.log(`  животных в модели: ${seeds.length} (реестр: ${registryAnimals})`);
console.log(`  справочников: пород ${breedRules.size}, групп ${groupRules.size}, быков ${bullRows.length}`);

function animalCreateData(seed: Seed): Omit<Prisma.AnimalCreateManyInput, "motherId"> {
  const searchKey = [
    String(seed.inventoryNo),
    seed.inzh?.toLowerCase() ?? "",
    seed.nameLower ?? "",
    seed.inzhDigits ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    id: seed.id,
    inventoryNo: seed.inventoryNo,
    inzh: seed.inzh,
    inzhDigits: seed.inzhDigits,
    name: seed.name,
    nameLower: seed.nameLower,
    sex: seed.sex,
    breedId: seed.breedName ? (breedIdByName.get(seed.breedName) ?? null) : null,
    breedRaw: seed.breedRaw,
    groupId: seed.groupName ? (groupIdByName.get(seed.groupName) ?? null) : null,
    groupRaw: seed.groupRaw,
    status: seed.status,
    birthDate: seed.birthDate,
    arrivalDate: seed.arrivalDate,
    origin: seed.origin,
    originCountryNo: seed.originCountryNo,
    // Мать проставляется вторым проходом: SQLite проверяет self-FK сразу,
    // а мать может оказаться позже в том же createMany.
    fatherBullId: seed.fatherBullId,
    inRegistry: seed.inRegistry,
    notes: seed.notes,
    searchKey,
  };
}

async function createManyChunks<T>(
  rows: T[],
  insert: (chunk: T[]) => Promise<unknown>,
  chunkSize = 200,
): Promise<void> {
  for (let index = 0; index < rows.length; index += chunkSize) {
    await insert(rows.slice(index, index + chunkSize));
  }
}

await createManyChunks(seeds, (chunk) =>
  prisma.animal.createMany({ data: chunk.map(animalCreateData) }),
);

// Матери — после вставки всех животных.
const seedsWithMother = seeds.filter((seed) => seed.motherSeedId);
for (let index = 0; index < seedsWithMother.length; index += 100) {
  const chunk = seedsWithMother.slice(index, index + 100);
  await prisma.$transaction(
    chunk.map((seed) =>
      prisma.animal.update({ where: { id: seed.id }, data: { motherId: seed.motherSeedId } }),
    ),
  );
}

// ---------------------------------------------------------------------------
// 6. События
// ---------------------------------------------------------------------------

const events = {
  inseminations: 0,
  calvings: 0,
  milk: 0,
  medical: 0,
  vetEvents: 0,
  movements: 0,
  disposals: 0,
};

// --- 6.1. Осеменения -------------------------------------------------------

const inseminationData: Prisma.InseminationCreateManyInput[] = [];
for (const row of inseminationRows) {
  const date = parseDate(row["Дата"]);
  const inventoryNo = toInt(row["Инв. №"]);
  if (!date || !inventoryNo) continue;

  const resolved = resolveSeed(inventoryNo, date, { femaleOnly: true, minAgeDays: 250 });
  if (!resolved) {
    issue({
      severity: "WARNING",
      category: "EVENT_WITHOUT_ANIMAL",
      entity: "Insemination",
      recordRef: `${inventoryNo} / ${iso(date)}`,
      message: `Осеменение не привязано: нет животного с инв. № ${inventoryNo}`,
      animalId: null,
    });
    continue;
  }
  if (resolved.outsideLifespan) eventOutsideLifespan.inseminations += 1;

  const resultRaw = text(row["Результат УЗИ"]).toLowerCase();
  const result = resultRaw.includes("стельн")
    ? "PREGNANT"
    : resultRaw.includes("ялов")
      ? "OPEN"
      : "UNKNOWN";

  inseminationData.push({
    animalId: resolved.seed.id,
    date,
    bullId: resolveBull(row["Бык"]),
    bullRaw: text(row["Бык"]) || null,
    sexedSemen: text(row["Семя с заданным полом"]).toLowerCase().startsWith("да") ? true : null,
    technician: text(row["Техник"]) || null,
    heatDetection: text(row["Как выявили готовность"]) || null,
    ultrasoundDate: parseDate(row["Дата УЗИ"]),
    result,
  });
}

await createManyChunks(inseminationData, (chunk) =>
  prisma.insemination.createMany({ data: chunk }),
);
events.inseminations = inseminationData.length;

// --- 6.2. Отёлы ------------------------------------------------------------

await createManyChunks(calvings, (chunk) =>
  prisma.calving.createMany({
    data: chunk.map((calving) => ({
      motherId: calving.motherId,
      date: calving.date,
      lactationNo: calving.lactationNo,
      course: calving.course,
      calfSex: calving.calfSex,
      calfWeightKg: calving.calfWeightKg,
      calfInventoryNo: calving.calfInventoryNo,
      calfAnimalId: calving.calfAnimalId,
      notes: calving.notes,
    })),
  }),
);
events.calvings = calvings.length;

// --- 6.3. Контрольные дойки ------------------------------------------------

const milkByKey = new Map<string, Prisma.MilkTestCreateManyInput>();
for (const row of milkRows) {
  const date = parseDate(row["Test date"]);
  const inventoryNo = toInt(row["Animal ID"]);
  if (!date || !inventoryNo) continue;

  const resolved = resolveSeed(inventoryNo, date, { femaleOnly: true, minAgeDays: 250 });
  if (!resolved) continue;
  if (resolved.outsideLifespan) eventOutsideLifespan.milk += 1;

  const key = `${resolved.seed.id}|${iso(date)}`;
  milkByKey.set(key, {
    animalId: resolved.seed.id,
    date,
    milkKg: toFloat(row["Milk (kg)"]),
    fatPct: toFloat(row["Fat (%)"]),
    proteinPct: toFloat(row["Protein (%)"]),
    scc: toInt(row["SCC (x1000/ml)"]),
    dim: toInt(row["DIM"]),
  });
}

const milkData = [...milkByKey.values()];
await createManyChunks(milkData, (chunk) => prisma.milkTest.createMany({ data: chunk }));
events.milk = milkData.length;

// --- 6.4. Ветжурнал --------------------------------------------------------

interface MedicalDraft {
  animalId: number | null;
  animalRaw: string | null;
  date: Date;
  diagnosisCode: string;
  diagnosisRaw: string | null;
  drug: string | null;
  dose: string | null;
  route: string | null;
  courseDays: number | null;
  milkWithdrawalDays: number | null;
  vetName: string | null;
  linkStatus: string;
}

const medicalDrafts: MedicalDraft[] = [];
const diagnosisRules = new Map<string, ReturnType<typeof normalizeDiagnosis>>();

for (const row of medicalRows) {
  const date = parseDate(row["Дата"]);
  const animalKey = text(row["Животное"]);
  if (!date || !animalKey) continue;

  const diagnosis = normalizeDiagnosis(row["Диагноз"]);
  diagnosisRules.set(diagnosis.code, diagnosis);

  let seed: Seed | null = null;
  let linkStatus = "LINKED";

  if (/^\d+$/.test(animalKey)) {
    seed = resolveSeed(Number(animalKey), date, { minAgeDays: 0 })?.seed ?? null;
  } else {
    const leading = animalKey.match(/^(\d+)\s+/);
    if (leading) {
      seed = resolveSeed(Number(leading[1]), date, { minAgeDays: 0 })?.seed ?? null;
    } else {
      // В журнале встречаются клички без номера. Сопоставляем только если
      // среди живых на эту дату животных кличка уникальна.
      const name = animalKey.toLowerCase().replace(/ё/g, "е");
      const candidates = (seedsByName.get(name) ?? []).filter((candidate) => {
        if (candidate.birthDate && candidate.birthDate.getTime() > date.getTime()) return false;
        if (candidate.disposalDate && date.getTime() > addDays(candidate.disposalDate, 45).getTime()) {
          return false;
        }
        return true;
      });
      if (candidates.length === 1) {
        seed = candidates[0];
      } else if (candidates.length > 1) {
        linkStatus = "AMBIGUOUS";
      } else {
        linkStatus = "UNLINKED";
      }
    }
  }

  if (!seed && linkStatus === "LINKED") linkStatus = "UNLINKED";

  if (!seed) {
    issue({
      severity: "WARNING",
      category: "UNLINKED_MEDICAL",
      entity: "MedicalRecord",
      recordRef: `${animalKey} / ${iso(date)}`,
      message:
        linkStatus === "AMBIGUOUS"
          ? `Ветзапись «${animalKey}» не привязана: кличка встречается у нескольких животных`
          : `Ветзапись «${animalKey}» не привязана: животное не найдено`,
      animalId: null,
    });
  }

  medicalDrafts.push({
    animalId: seed?.id ?? null,
    animalRaw: animalKey,
    date,
    diagnosisCode: diagnosis.code,
    diagnosisRaw: text(row["Диагноз"]) || null,
    drug: text(row["Препарат"]) || null,
    dose: text(row["Доза"]) || null,
    route: text(row["Способ введения"]) || null,
    courseDays: toInt(row["Курс, дн."]),
    milkWithdrawalDays: toInt(row["Ожидание по молоку, дн."]),
    vetName: text(row["Ветврач"]) || null,
    linkStatus,
  });
}

const diagnosisIdByCode = new Map<string, number>();
for (const rule of diagnosisRules.values()) {
  const diagnosis = await prisma.diagnosis.create({
    data: { code: rule.code, name: rule.name, category: rule.category },
  });
  diagnosisIdByCode.set(rule.code, diagnosis.id);
}

await createManyChunks(medicalDrafts, (chunk) =>
  prisma.medicalRecord.createMany({
    data: chunk.map((record) => ({
      animalId: record.animalId,
      animalRaw: record.animalRaw,
      date: record.date,
      diagnosisId: diagnosisIdByCode.get(record.diagnosisCode) ?? null,
      diagnosisRaw: record.diagnosisRaw,
      drug: record.drug,
      dose: record.dose,
      route: record.route,
      courseDays: record.courseDays,
      milkWithdrawalDays: record.milkWithdrawalDays,
      vetName: record.vetName,
      linkStatus: record.linkStatus,
    })),
  }),
);
events.medical = medicalDrafts.length;

// --- 6.5. Ветмероприятия ---------------------------------------------------

const vetEventData: Prisma.VetEventCreateManyInput[] = [];
const seedsByInzhDigits = new Map<string, Seed[]>();
for (const seed of seeds) {
  if (!seed.inzhDigits) continue;
  const list = seedsByInzhDigits.get(seed.inzhDigits) ?? [];
  list.push(seed);
  seedsByInzhDigits.set(seed.inzhDigits, list);
}

for (const row of vetEventRows) {
  const date = parseDate(row["Дата"]);
  if (!date) continue;

  const rawInzh = text(row["ИНЖ"]);
  const digits = inzhDigits(rawInzh);
  const candidates = digits ? (seedsByInzhDigits.get(digits) ?? []) : [];
  const seed = resolveSeed(candidates[0]?.inventoryNo ?? null, date)?.seed ?? null;
  const chosen =
    candidates.length === 1
      ? candidates[0]
      : candidates.length > 1
        ? candidates
            .filter((candidate) => !candidate.birthDate || candidate.birthDate <= date)
            .sort((a, b) => (b.birthDate?.getTime() ?? 0) - (a.birthDate?.getTime() ?? 0))[0] ?? null
        : seed;

  if (!chosen) {
    issue({
      severity: "WARNING",
      category: "UNLINKED_VET_EVENT",
      entity: "VetEvent",
      recordRef: `${rawInzh} / ${iso(date)}`,
      message: `Ветмероприятие «${text(row["Мероприятие"])}» не привязано: ИНЖ ${rawInzh} отсутствует в реестре`,
      animalId: null,
    });
  } else if (chosen.disposalDate && date > addDays(chosen.disposalDate, 45)) {
    eventOutsideLifespan.vetEvents += 1;
  }

  vetEventData.push({
    animalId: chosen?.id ?? null,
    animalRaw: rawInzh || null,
    date,
    type: normalizeVetType(row["Мероприятие"]),
    typeRaw: text(row["Мероприятие"]) || null,
    method: text(row["Препарат / метод"]) || null,
    series: text(row["Серия"]) || null,
    result: normalizeVetResult(row["Результат"]),
    resultRaw: text(row["Результат"]) || null,
    linkStatus: chosen ? "LINKED" : "UNLINKED",
  });
}

await createManyChunks(vetEventData, (chunk) =>
  prisma.vetEvent.createMany({ data: chunk }),
);
events.vetEvents = vetEventData.length;

// --- 6.6. Перемещения ------------------------------------------------------

const movementData: Prisma.MovementCreateManyInput[] = [];
for (const row of movementRows) {
  const date = parseDate(row["Дата"]);
  const inventoryNo = toInt(row["Инв. №"]);
  if (!date || !inventoryNo) continue;

  const resolved = resolveSeed(inventoryNo, date);
  if (!resolved) {
    issue({
      severity: "WARNING",
      category: "EVENT_WITHOUT_ANIMAL",
      entity: "Movement",
      recordRef: `${inventoryNo} / ${iso(date)}`,
      message: `Перемещение не привязано: нет животного с инв. № ${inventoryNo}`,
      animalId: null,
    });
    continue;
  }
  if (resolved.outsideLifespan) eventOutsideLifespan.movements += 1;

  const fromName = registerGroup(row["Откуда"]);
  const toName = registerGroup(row["Куда"]);

  movementData.push({
    animalId: resolved.seed.id,
    date,
    fromGroupId: fromName ? (groupIdByName.get(fromName) ?? null) : null,
    toGroupId: toName ? (groupIdByName.get(toName) ?? null) : null,
    fromRaw: text(row["Откуда"]) || null,
    toRaw: text(row["Куда"]) || null,
    reason: text(row["Основание"]) || null,
  });
}

await createManyChunks(movementData, (chunk) =>
  prisma.movement.createMany({ data: chunk }),
);
events.movements = movementData.length;

// --- 6.7. Выбытие ----------------------------------------------------------

await createManyChunks(disposals, (chunk) =>
  prisma.disposal.createMany({
    data: chunk.map((disposal) => ({
      animalId: disposal.animalId,
      date: disposal.date,
      inzh: disposal.inzh,
      inventoryNo: disposal.inventoryNo,
      kind: disposal.kind,
      kindRaw: disposal.kindRaw,
      reason: disposal.reason,
      liveWeightKg: disposal.liveWeightKg,
      actNo: disposal.actNo,
    })),
  }),
);
events.disposals = disposals.length;

// ---------------------------------------------------------------------------
// 7. Проблемы качества данных
// ---------------------------------------------------------------------------

// Переиспользованные инвентарные номера: 68 случаев, когда под одним номером
// живут разные особи (старая корова и родившийся позже телёнок).
const registryByInv = new Map<number, Seed[]>();
for (const seed of seeds.filter((item) => item.inRegistry)) {
  const list = registryByInv.get(seed.inventoryNo) ?? [];
  list.push(seed);
  registryByInv.set(seed.inventoryNo, list);
}
let reusedInventoryCount = 0;
for (const [inventoryNo, list] of registryByInv) {
  if (list.length < 2) continue;
  reusedInventoryCount += 1;
  issue({
    severity: "WARNING",
    category: "REUSED_INVENTORY",
    entity: "Animal",
    recordRef: String(inventoryNo),
    message: `Инв. № ${inventoryNo} используется ${list.length} раз: ${list
      .map(
        (item) =>
          `${item.name ?? "без клички"} (${item.birthDate ? iso(item.birthDate) : "дата рождения ?"}, ${item.inzh ?? "без ИНЖ"})`,
      )
      .join("; ")}. События разнесены по датам.`,
    animalId: list[0]?.id ?? null,
  });
}

// Дубли ИНЖ — обычно двойной ввод одной карточки либо ошибка биркования.
const registryByInzh = new Map<string, Seed[]>();
for (const seed of seeds.filter((item) => item.inRegistry && item.inzhDigits)) {
  const list = registryByInzh.get(seed.inzhDigits!) ?? [];
  list.push(seed);
  registryByInzh.set(seed.inzhDigits!, list);
}
for (const [digits, list] of registryByInzh) {
  if (list.length < 2) continue;
  issue({
    severity: "ERROR",
    category: "DUPLICATE_INZH",
    entity: "Animal",
    recordRef: digits,
    message: `ИНЖ ${list[0].inzh} встречается у ${list.length} животных (инв. № ${list
      .map((item) => item.inventoryNo)
      .join(", ")}). Требуется сверка бирок.`,
    animalId: list[0]?.id ?? null,
  });
}

for (const seed of seeds.filter((item) => item.inRegistry && !item.inzh)) {
  issue({
    severity: "WARNING",
    category: "MISSING_INZH",
    entity: "Animal",
    recordRef: String(seed.inventoryNo),
    message: `У животного ${seed.inventoryNo} не указан ИНЖ — невозможна сверка с ветмероприятиями`,
    animalId: seed.id,
  });
}

for (const seed of seeds.filter((item) => item.inRegistry && item.status === "ACTIVE" && !item.groupName)) {
  issue({
    severity: "INFO",
    category: "MISSING_GROUP",
    entity: "Animal",
    recordRef: String(seed.inventoryNo),
    message: `У активного животного ${seed.inventoryNo} не указана производственная группа`,
    animalId: seed.id,
  });
}

for (const [table, count] of Object.entries(eventOutsideLifespan)) {
  if (!count) continue;
  issue({
    severity: "WARNING",
    category: "EVENT_OUTSIDE_LIFESPAN",
    entity: table,
    recordRef: null,
    message: `${count} событий попали за пределы жизни выбранной особи (переиспользованные номера). Проверьте привязку по датам.`,
    animalId: null,
  });
}

const animalsOutsideRegistry = seeds.filter((seed) => !seed.inRegistry).length;
console.log(`  восстановлено животных вне реестра: ${animalsOutsideRegistry}`);
console.log(`  проблем качества данных: ${issues.length}`);

await createManyChunks(
  issues.map((item) => ({
    severity: item.severity,
    category: item.category,
    entity: item.entity,
    recordRef: item.recordRef,
    message: item.message,
    animalId: item.animalId,
  })),
  (chunk) => prisma.dataQualityIssue.createMany({ data: chunk }),
  200,
);

const totalEvents =
  events.inseminations +
  events.calvings +
  events.milk +
  events.medical +
  events.vetEvents +
  events.movements +
  events.disposals;

const issueSummary = issues.reduce<Record<string, number>>((accumulator, item) => {
  accumulator[item.category] = (accumulator[item.category] ?? 0) + 1;
  return accumulator;
}, {});

await prisma.importRun.update({
  where: { id: importRun.id },
  data: {
    finishedAt: new Date(),
    animals: seeds.length,
    events: totalEvents,
    issues: issues.length,
    statsJson: JSON.stringify({
      registryAnimals,
      animalsOutsideRegistry,
      reusedInventoryCount,
      events,
      issues: issueSummary,
      outsideLifespan: eventOutsideLifespan,
      vetTypes: VET_TYPE_LABELS,
    }),
  },
});

// После импорта пересчитываем оперативный статус здоровья каждого животного
// и срок ожидания молока из ветжурнала (src/lib/health.ts).
{
  const ids = await prisma.animal.findMany({ select: { id: true } });
  for (const { id } of ids) {
    await recomputeAnimalHealth(id, prisma);
  }
}

console.log("\nГотово.");
console.log(`  животных: ${seeds.length}`);
console.log(`  событий:  ${totalEvents.toLocaleString("ru-RU")}`);
console.log(`  из них:`);
console.log(`    осеменения:        ${events.inseminations.toLocaleString("ru-RU")}`);
console.log(`    отёлы:             ${events.calvings.toLocaleString("ru-RU")}`);
console.log(`    контрольные дойки: ${events.milk.toLocaleString("ru-RU")}`);
console.log(`    ветжурнал:         ${events.medical.toLocaleString("ru-RU")}`);
console.log(`    ветмероприятия:    ${events.vetEvents.toLocaleString("ru-RU")}`);
console.log(`    перемещения:       ${events.movements.toLocaleString("ru-RU")}`);
console.log(`    выбытие:           ${events.disposals.toLocaleString("ru-RU")}`);
console.log(`  переиспользовано инв. номеров: ${reusedInventoryCount}`);
console.log(`  проблем в журнале: ${issues.length}`);
console.log("\nЗапуск: npm run dev → http://localhost:3100\n");

await prisma.$disconnect();
