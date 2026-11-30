/**
 * Подписанный сессионный токен (JWT-подобный, но без внешней библиотеки).
 *
 * Формат: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
 * Файл использует только WebCrypto, поэтому его можно импортировать и в
 * Node-сервере, и в Edge middleware. Секрет берётся из SESSION_SECRET.
 */

export const SESSION_COOKIE = "boviid_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 дней

export interface SessionPayload {
  uid: number;
  role: string;
  exp: number;
}

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "SESSION_SECRET не задан. Добавьте длинный случайный секрет в .env (см. .env.example).",
    );
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmac(payload: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return new Uint8Array(signature);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = toBase64Url(await hmac(body));
  return `${body}.${signature}`;
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  try {
    const expected = await hmac(body);
    if (!constantTimeEqual(expected, fromBase64Url(signature))) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (!payload || typeof payload.uid !== "number" || typeof payload.exp !== "number") return null;
    if (payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Удобный конструктор payload с TTL по умолчанию. */
export function buildSessionPayload(uid: number, role: string, ttlSeconds = SESSION_MAX_AGE_SECONDS): SessionPayload {
  return { uid, role, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
}
