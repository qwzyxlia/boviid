import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Хэширование паролей через scrypt из стандартной библиотеки Node.
 * Формат хранения: scrypt$<salt hex>$<hash hex>. Соль уникальна для каждого
 * пользователя, поэтому одинаковые пароли дают разные хэши.
 */
const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algorithm, salt, hash] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !hash) return false;
  try {
    const expected = Buffer.from(hash, "hex");
    const actual = scryptSync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
