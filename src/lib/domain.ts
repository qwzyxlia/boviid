/**
 * Доменные справочники BoviID.
 *
 * Исходные Excel-файлы содержат десятки вариантов написания одной и той же
 * сущности: «Голштинская» / «голшт.» / «Голштино-фризская», «Дойное 2» /
 * «Дойная гр. 2», «выбыл» / «выбыла» / «продана». Здесь собраны правила
 * приведения к каноническим значениям. Импорт и UI используют один и тот же
 * источник правил, поэтому подписи в интерфейсе не расходятся с БД.
 */

export const ANIMAL_STATUS = {
  ACTIVE: "ACTIVE",
  SOLD: "SOLD",
  LEFT: "LEFT",
  CULLED: "CULLED",
  DEAD: "DEAD",
  UNKNOWN: "UNKNOWN",
} as const;

export type AnimalStatus = (typeof ANIMAL_STATUS)[keyof typeof ANIMAL_STATUS];

export const STATUS_LABELS: Record<AnimalStatus, string> = {
  ACTIVE: "В стаде",
  SOLD: "Продан(а)",
  LEFT: "Выбыл(а)",
  CULLED: "Выбракован(а)",
  DEAD: "Погиб(ла)",
  UNKNOWN: "Нет данных",
};

export type StatusTone = "green" | "red" | "amber" | "gray";

export const STATUS_TONES: Record<AnimalStatus, StatusTone> = {
  ACTIVE: "green",
  SOLD: "gray",
  LEFT: "gray",
  CULLED: "amber",
  DEAD: "red",
  UNKNOWN: "gray",
};

export const SEX = {
  FEMALE: "FEMALE",
  MALE: "MALE",
  UNKNOWN: "UNKNOWN",
} as const;

export type AnimalSex = (typeof SEX)[keyof typeof SEX];

export const SEX_LABELS: Record<AnimalSex, string> = {
  FEMALE: "Женский",
  MALE: "Мужской",
  UNKNOWN: "Не указан",
};

export const MILK_RESULT = {
  PREGNANT: "PREGNANT",
  OPEN: "OPEN",
  UNKNOWN: "UNKNOWN",
} as const;

export const PREGNANCY_LABELS: Record<string, string> = {
  PREGNANT: "Стельная",
  OPEN: "Яловая",
  UNKNOWN: "Без УЗИ",
};

export const VET_TYPES = [
  "TUBERCULIN",
  "BRUCELLOSIS",
  "FMD",
  "ANTHRAX",
  "IBR_BVD_PI3",
  "LEUKOSIS",
  "OTHER",
] as const;

export type VetType = (typeof VET_TYPES)[number];

export const VET_TYPE_LABELS: Record<VetType, string> = {
  TUBERCULIN: "Туберкулинизация",
  BRUCELLOSIS: "Исследование на бруцеллёз",
  FMD: "Вакцинация против ящура",
  ANTHRAX: "Вакцинация против сибирской язвы",
  IBR_BVD_PI3: "Вакцинация против ИРТ, ВД, ПГ-3",
  LEUKOSIS: "Исследование на лейкоз",
  OTHER: "Другое мероприятие",
};

/**
 * Периодичность плановых ветмероприятий. В исходных данных нет будущих дат,
 * поэтому «ближайшее плановое» рассчитывается как последнее фактическое
 * мероприятие + нормативный интервал. Это прогноз, а не запись из Excel —
 * в UI он подписан явно.
 */
export const VET_PLAN_INTERVALS: Record<VetType, number> = {
  TUBERCULIN: 365,
  BRUCELLOSIS: 365,
  LEUKOSIS: 365,
  ANTHRAX: 365,
  IBR_BVD_PI3: 365,
  FMD: 182,
  OTHER: 365,
};

export const CALVING_COURSE_LABELS: Record<string, string> = {
  EASY: "Лёгкий",
  ASSISTED: "С помощью",
  HARD: "Тяжёлый",
  UNKNOWN: "Не указан",
};

export const DISPOSAL_KIND_LABELS: Record<string, string> = {
  SALE: "Продажа",
  CULLING: "Выбраковка",
  DEATH: "Гибель",
  OTHER: "Прочее",
};

/**
 * Оперативные статусы здоровья (Animal.healthStatus). Пересчитываются
 * бизнес-правилом src/lib/health.ts после изменений ветжурнала, перемещений
 * и выбытия. В UI это цветные бейджи: зелёный / жёлтый / красный.
 */
export const HEALTH_STATUS_LABELS: Record<string, string> = {
  HEALTHY: "Здорова",
  SICK: "Наблюдение",
  TREATMENT: "Лечение",
  QUARANTINE: "Карантин",
  DISPOSED: "Выбыла",
};

export const HEALTH_STATUS_TONES: Record<string, "green" | "red" | "amber" | "gray"> = {
  HEALTHY: "green",
  SICK: "amber",
  TREATMENT: "amber",
  QUARANTINE: "red",
  DISPOSED: "gray",
};

/** Причины, которые чаще всего вводят вручную — подсказки в форме. */
export const MOVEMENT_REASONS = [
  "Плановое формирование группы",
  "Перевод в родильное отделение",
  "Перевод в сухостой",
  "В госпиталь (лечение)",
  "В карантин",
  "Возврат из карантина",
  "Перевод на раздой",
  "Продажа / передача",
] as const;

export const DIAGNOSIS_CATEGORY_LABELS: Record<string, string> = {
  REPRODUCTION: "Репродукция",
  UDDER: "Молочная железа",
  METABOLIC: "Обмен веществ",
  LIMB: "Конечности",
  OTHER: "Прочее",
};

export type GroupCategory =
  | "MILKING"
  | "DRY"
  | "HEIFER"
  | "CALF"
  | "MATERNITY"
  | "QUARANTINE"
  | "HOSPITAL"
  | "OTHER";

export interface GroupRule {
  name: string;
  category: GroupCategory;
  sortOrder: number;
}

/** Группы, в которых животное считается дойным (для метрик продуктивности). */
export const MILKING_CATEGORIES: GroupCategory[] = ["MILKING", "MATERNITY"];

const GROUP_RULES: Array<{ test: RegExp; rule: GroupRule }> = [
  { test: /^родильн/i, rule: { name: "Родильное", category: "MATERNITY", sortOrder: 5 } },
  { test: /^раздой/i, rule: { name: "Раздой", category: "MILKING", sortOrder: 10 } },
  { test: /^новотел/i, rule: { name: "Новотельные", category: "MILKING", sortOrder: 20 } },
  { test: /^дойн/i, rule: { name: "Дойное", category: "MILKING", sortOrder: 30 } },
  { test: /^сухостой/i, rule: { name: "Сухостой", category: "DRY", sortOrder: 40 } },
  { test: /^нетел/i, rule: { name: "Нетели", category: "HEIFER", sortOrder: 50 } },
  { test: /случн/i, rule: { name: "Тёлки случного возраста", category: "HEIFER", sortOrder: 60 } },
  { test: /6\s*[-–]\s*12/, rule: { name: "Тёлки 6–12 мес", category: "HEIFER", sortOrder: 70 } },
  { test: /3\s*[-–]\s*6/, rule: { name: "Тёлки 3–6 мес", category: "CALF", sortOrder: 80 } },
  { test: /телят|до\s*3/i, rule: { name: "Телята до 3 мес", category: "CALF", sortOrder: 90 } },
  { test: /профилактор/i, rule: { name: "Профилакторий", category: "CALF", sortOrder: 100 } },
  { test: /госпитал/i, rule: { name: "Госпиталь", category: "HOSPITAL", sortOrder: 110 } },
  { test: /карантин/i, rule: { name: "Карантин", category: "QUARANTINE", sortOrder: 120 } },
];

/**
 * Приводит «Дойное 2», «Дойная гр. 2», «дойн.2» к одной группе,
 * сохраняя номер: разные доильные группы — это разные объекты учёта.
 */
export function normalizeGroup(raw: unknown): GroupRule | null {
  const source = text(raw);
  if (!source) return null;

  const cleaned = source
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (/^дойн/.test(cleaned)) {
    const match = cleaned.match(/(\d+)/);
    const suffix = match ? ` ${match[1]}` : "";
    return { name: `Дойное${suffix}`, category: "MILKING", sortOrder: 30 + Number(match?.[1] ?? 0) };
  }

  for (const { test, rule } of GROUP_RULES) {
    // Специальная проверка для "до 3 мес": регулярка /до\s*3/ не должна
    // захватывать "Телки 3-6 мес" — поэтому проверяем категории по порядку.
    if (test.test(cleaned)) return rule;
  }

  return {
    name: source,
    category: "OTHER",
    sortOrder: 200,
  };
}

const BREED_RULES: Array<{ test: RegExp; name: string }> = [
  // «Ангус x голшт.» должно попасть в помесь, а не в голштинскую, поэтому
  // проверка ангуса идёт раньше.
  { test: /ангус|помес/i, name: "Помесь (ангус)" },
  { test: /голшт/i, name: "Голштинская" },
  { test: /черн|ч\/п/i, name: "Чёрно-пёстрая" },
  { test: /симмент/i, name: "Симментальская" },
  { test: /айршир/i, name: "Айрширская" },
];

export function normalizeBreed(raw: unknown): string | null {
  const source = text(raw);
  if (!source) return null;
  for (const { test, name } of BREED_RULES) {
    if (test.test(source.replace(/ё/g, "е"))) return name;
  }
  return source;
}

export function normalizeStatus(raw: unknown): AnimalStatus {
  const value = text(raw).toLowerCase();
  if (!value) return "UNKNOWN";
  if (value.includes("в стаде") || value.includes("актив")) return "ACTIVE";
  if (value.includes("продан")) return "SOLD";
  if (value.includes("выбраков")) return "CULLED";
  if (value.includes("погиб") || value.includes("падеж")) return "DEAD";
  if (value.includes("выбыл")) return "LEFT";
  return "UNKNOWN";
}

export function normalizeSex(raw: unknown): AnimalSex {
  const value = text(raw).toLowerCase();
  if (!value) return "UNKNOWN";
  if (value.startsWith("быч") || value === "б" || value.includes("муж")) return "MALE";
  if (
    value.startsWith("тел") ||
    value === "т" ||
    value.includes("коров") ||
    value.includes("жен")
  ) {
    return "FEMALE";
  }
  return "UNKNOWN";
}

export function normalizeVetType(raw: unknown): VetType {
  const value = text(raw).toLowerCase().replace(/ё/g, "е");
  if (value.includes("туберкул")) return "TUBERCULIN";
  if (value.includes("бруцелл")) return "BRUCELLOSIS";
  if (value.includes("ящур")) return "FMD";
  if (value.includes("сибирской язв") || value.includes("сибирская язв")) return "ANTHRAX";
  if (value.includes("ирт") || value.includes("вд") || value.includes("пг-3")) return "IBR_BVD_PI3";
  if (value.includes("лейкоз")) return "LEUKOSIS";
  return "OTHER";
}

export function normalizeVetResult(raw: unknown): "NEGATIVE" | "POSITIVE" | "NA" | "UNKNOWN" {
  const value = text(raw).toLowerCase().replace(/ё/g, "е");
  if (!value) return "UNKNOWN";
  if (value === "-" || value.includes("нет данных")) return "NA";
  if (value.includes("полож") || value.startsWith("пол")) return "POSITIVE";
  if (value.includes("отриц") || value.startsWith("отр")) return "NEGATIVE";
  return "UNKNOWN";
}

export function normalizeCalvingCourse(raw: unknown): "EASY" | "ASSISTED" | "HARD" | "UNKNOWN" {
  const value = text(raw).toLowerCase();
  if (value.includes("легк")) return "EASY";
  if (value.includes("помощ")) return "ASSISTED";
  if (value.includes("тяжел") || value.includes("тяжёл")) return "HARD";
  return "UNKNOWN";
}

export function normalizeDisposalKind(raw: unknown): "SALE" | "CULLING" | "DEATH" | "OTHER" {
  const value = text(raw).toLowerCase();
  if (value.includes("гибел")) return "DEATH";
  if (value.includes("выбраков")) return "CULLING";
  if (value.includes("продаж") || value.includes("прода")) return "SALE";
  return "OTHER";
}

export interface DiagnosisRule {
  code: string;
  name: string;
  category: "REPRODUCTION" | "UDDER" | "METABOLIC" | "LIMB" | "OTHER";
}

const DIAGNOSIS_RULES: Array<{ test: RegExp; rule: DiagnosisRule }> = [
  {
    test: /задержан/i,
    rule: { code: "RETAINED_PLACENTA", name: "Задержание последа", category: "REPRODUCTION" },
  },
  {
    test: /мастит/i,
    rule: { code: "MASTITIS", name: "Мастит", category: "UDDER" },
  },
  {
    test: /эндометрит/i,
    rule: { code: "ENDOMETRITIS", name: "Эндометрит", category: "REPRODUCTION" },
  },
  {
    test: /кетоз/i,
    rule: { code: "KETOSIS", name: "Кетоз", category: "METABOLIC" },
  },
  {
    test: /пододерматит|ламинит|язва подошв|хромот|копыт/i,
    rule: { code: "LAMENESS", name: "Болезни конечностей", category: "LIMB" },
  },
  {
    test: /мортелларо/i,
    rule: { code: "MORTELLARO", name: "Болезнь Мортелларо", category: "LIMB" },
  },
  {
    test: /прерыван|аборт/i,
    rule: { code: "ABORTION", name: "Прерывание стельности", category: "REPRODUCTION" },
  },
  {
    test: /гипокальцием/i,
    rule: { code: "HYPOCALCEMIA", name: "Гипокальциемия", category: "METABOLIC" },
  },
  {
    test: /родильн.*парез|парез/i,
    rule: { code: "MILK_FEVER", name: "Родильный парез", category: "METABOLIC" },
  },
];

/** Возвращает канонический диагноз + сохраняет исходное написание в UI. */
export function normalizeDiagnosis(raw: unknown): DiagnosisRule {
  const source = text(raw) || "Не указан";
  for (const { test, rule } of DIAGNOSIS_RULES) {
    if (test.test(source)) return rule;
  }
  return {
    code: `OTHER_${slug(source)}`,
    name: source,
    category: "OTHER",
  };
}

export function normalizeInzh(raw: unknown): string | null {
  const value = text(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return value || null;
}

/** Последние 9 цифр ИНЖ — устойчивый ключ для вариантов «KZ T1 …», «T…», «KZT…». */
export function inzhDigits(raw: unknown): string | null {
  const digits = text(raw).replace(/\D/g, "");
  return digits ? digits.slice(-9) : null;
}

export function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim().replace(/\s+/g, " ");
}

export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40)
    .toUpperCase();
}

export const ROLE_HINT = {
  zootechnician: "Зоотехник видит воспроизводство, отёлы и продуктивность",
  vet: "Ветврач видит лечение, вакцинации и ограничения по молоку",
  manager: "Руководитель видит сводные показатели и качество данных",
} as const;
