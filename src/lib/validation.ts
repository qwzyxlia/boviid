/**
 * Небольшие помощники для server actions: разбор FormData, проверка дат и
 * чисел. Валидация всегда повторяется на сервере, даже если те же правила
 * продублированы в HTML-атрибутах формы.
 */

export type FieldErrors = Record<string, string>;

export function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function readOptionalString(formData: FormData, key: string): string | null {
  const value = readString(formData, key);
  return value ? value : null;
}

export function readInt(formData: FormData, key: string): number | null {
  const value = readString(formData, key);
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

export function readFloat(formData: FormData, key: string): number | null {
  const value = readString(formData, key).replace(",", ".");
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function readBool(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

/**
 * Дата из <input type="date"> — это календарный день без времени. Храним её
 * как UTC-полночь, чтобы не зависеть от часового пояса сервера.
 */
export function readDate(formData: FormData, key: string): Date | null {
  const value = readString(formData, key);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function dateToInput(date: Date | null | undefined): string {
  if (!date) return "";
  return date.toISOString().slice(0, 10);
}

/** Возвращает ошибку, если дата в будущем или раньше рождения животного. */
export function validateEventDate(
  date: Date | null,
  options: { birthDate?: Date | null; disposalDate?: Date | null; field?: string } = {},
): string | null {
  const field = options.field ?? "date";
  if (!date) return "Укажите дату события";
  if (date.getTime() > todayUtc().getTime()) return "Дата не может быть в будущем";
  if (options.birthDate && date < options.birthDate) return "Дата раньше рождения животного";
  if (options.disposalDate && date > options.disposalDate) {
    return "Дата позже выбытия животного";
  }
  void field;
  return null;
}

export function numericRange(
  value: number | null,
  options: { min: number; max: number; label: string; required?: boolean },
): string | null {
  if (value === null) return options.required ? `${options.label}: обязательное поле` : null;
  if (value < options.min || value > options.max) {
    return `${options.label}: допустимо от ${options.min} до ${options.max}`;
  }
  return null;
}
