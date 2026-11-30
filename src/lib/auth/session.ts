import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isRole, type Role } from "@/lib/roles";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  buildSessionPayload,
  signSessionToken,
  verifySessionToken,
} from "./token";

export interface CurrentUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  assignedGroupId: number | null;
  assignedGroupName: string | null;
}

/**
 * Пользователь текущей сессии. Токен проверяется криптографически, а затем
 * пользователь перечитывается из БД — это позволяет мгновенно отключать
 * доступ (isActive) и менять роль без перевыпуска cookie.
 *
 * cache() дедуплицирует запрос в пределах одного серверного рендера:
 * layout, страница и дочерние компоненты получают один и тот же объект.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const store = await cookies();
  const payload = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.uid },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      assignedGroupId: true,
      assignedGroup: { select: { name: true } },
    },
  });
  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: isRole(user.role) ? user.role : "OPERATOR",
    isActive: user.isActive,
    assignedGroupId: user.assignedGroupId,
    assignedGroupName: user.assignedGroup?.name ?? null,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireDirector(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "DIRECTOR") redirect("/?denied=director");
  return user;
}

/**
 * Второй контур защиты для серверных страниц. Middleware уже закрывает
 * маршруты, но страница проверяет роль ещё раз: если конфигурация middleware
 * изменится или появится новый способ вызова, данные не утекут.
 */
export async function requireRole(allowed: Role[], denied = "раздел"): Promise<CurrentUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) redirect(`/?denied=${encodeURIComponent(denied)}`);
  return user;
}

/** Вызывается только из server action / route handler после успешного входа. */
export async function setSessionCookie(user: { id: number; role: string }) {
  const token = await signSessionToken(buildSessionPayload(user.id, user.role));
  const store = await cookies();
  // Secure-cookie по умолчанию включается в production. Для демо на http
  // (локальная сеть, временный VPS без TLS) можно явно поставить
  // COOKIE_SECURE=false — иначе браузер не отправит cookie и вход «не сработает».
  const secure =
    process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false";
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
