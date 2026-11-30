/**
 * Форматирование дат и чисел. Все даты в БД хранятся как UTC-полночь
 * календарного дня, поэтому Intl всегда получает timeZone: "UTC" — иначе
 * на машине в UTC+5 дата «уедет» на день назад.
 */

const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "май",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}.${month}.${date.getUTCFullYear()}`;
}

export function formatDateLong(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getUTCDate()} ${MONTHS_GENITIVE[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function formatDateShort(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${String(date.getUTCDate()).padStart(2, "0")} ${MONTHS_SHORT[date.getUTCMonth()]}`;
}

export function toIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function formatNumber(
  value: number | null | undefined,
  maximumFractionDigits = 0,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits }).format(value);
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: digits,
  }).format(value)}%`;
}

export function formatKg(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: digits,
  }).format(value)} кг`;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** «4 года 2 мес» — приблизительный возраст, достаточный для карточки. */
export function formatAge(birthDate: Date | null | undefined, at: Date = new Date()): string {
  if (!birthDate) return "—";
  const days = daysBetween(birthDate, at);
  if (days < 0) return "ещё не родилась";
  if (days < 31) return `${days} дн.`;

  let months = Math.max(0, Math.round(days / 30.4375));
  const years = Math.floor(months / 12);
  months -= years * 12;

  if (years === 0) return `${months} мес.`;
  if (months === 0) return plural(years, ["год", "года", "лет"]);
  return `${plural(years, ["год", "года", "лет"])} ${months} мес.`;
}

export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return `${n} ${forms[2]}`;
  if (last > 1 && last < 5) return `${n} ${forms[1]}`;
  if (last === 1) return `${n} ${forms[0]}`;
  return `${n} ${forms[2]}`;
}

export function pluralWord(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

/**
 * «5 минут назад» для ленты аудита. В отличие от formatDate, работает с
 * точным временем события (createdAt), а не с календарным днём.
 */
export function formatRelative(
  value: Date | string | null | undefined,
  now: Date = new Date(),
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  if (seconds < 60) return "только что";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${plural(minutes, ["минуту", "минуты", "минут"])} назад`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, ["час", "часа", "часов"])} назад`;

  const days = Math.floor(hours / 24);
  if (days < 31) return `${plural(days, ["день", "дня", "дней"])} назад`;

  return formatDate(date);
}

export function ageInDays(birthDate: Date | null | undefined, at: Date): number | null {
  if (!birthDate) return null;
  return daysBetween(birthDate, at);
}
