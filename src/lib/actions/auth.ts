"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { clearSessionCookie, requireDirector, requireUser, setSessionCookie } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { isRole, roleLabel, type Role } from "@/lib/roles";
import { readInt, readString, type FieldErrors } from "@/lib/validation";

export interface AuthActionState {
  ok: boolean;
  message: string;
  errors?: FieldErrors;
}

// Начальное состояние формы живёт в src/lib/action-state.ts:
// файл "use server" может экспортировать только async-функции.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeNext(value: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function validateRegistration(formData: FormData) {
  const errors: FieldErrors = {};
  const fullName = readString(formData, "fullName");
  const email = readString(formData, "email").toLowerCase();
  const password = readString(formData, "password");
  const confirm = readString(formData, "confirm");

  if (fullName.length < 2) errors.fullName = "Укажите имя и фамилию";
  if (!EMAIL_RE.test(email)) errors.email = "Некорректный email";
  if (password.length < 8) errors.password = "Минимум 8 символов";
  if (password !== confirm) errors.confirm = "Пароли не совпадают";

  return { errors, fullName, email, password };
}

// ---------------------------------------------------------------------------
// Вход
// ---------------------------------------------------------------------------

export async function loginAction(
  _previous: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();
  const password = readString(formData, "password");
  if (!email || !password) {
    return { ok: false, message: "Введите email и пароль" };
  }

  let target = safeNext(readString(formData, "next"));
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      return { ok: false, message: "Неверный email или пароль" };
    }

    await setSessionCookie(user);
    await writeAudit({
      actor: { id: user.id, fullName: user.fullName, role: isRole(user.role) ? user.role : "OPERATOR" },
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
      summary: "Вход в систему",
    });
    if (!isRole(user.role)) target = "/";
  } catch {
    return { ok: false, message: "Не удалось войти. Попробуйте ещё раз." };
  }

  redirect(target);
}

// ---------------------------------------------------------------------------
// Регистрация: первый пользователь становится руководителем, дальше — только
// приглашение через раздел «Пользователи».
// ---------------------------------------------------------------------------

export async function registerAction(
  _previous: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const existing = await prisma.user.count();
  if (existing > 0) {
    return {
      ok: false,
      message: "Регистрация закрыта. Новых пользователей создаёт руководитель в разделе «Пользователи».",
    };
  }

  const { errors, fullName, email, password } = validateRegistration(formData);
  if (Object.keys(errors).length) return { ok: false, message: "Проверьте поля", errors };

  const duplicate = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (duplicate) return { ok: false, message: "Пользователь с таким email уже существует" };

  const user = await prisma.user.create({
    data: {
      email,
      fullName,
      role: "DIRECTOR",
      passwordHash: hashPassword(password),
    },
  });

  await setSessionCookie(user);
  await writeAudit({
    actor: { id: user.id, fullName: user.fullName, role: "DIRECTOR" },
    action: "REGISTER",
    entity: "User",
    entityId: user.id,
    summary: "Первый пользователь — руководитель хозяйства",
  });
  redirect("/");
}

// ---------------------------------------------------------------------------
// Выход
// ---------------------------------------------------------------------------

export async function logoutAction(): Promise<void> {
  const user = await requireUser();
  await writeAudit({
    actor: { id: user.id, fullName: user.fullName, role: user.role },
    action: "LOGOUT",
    entity: "User",
    entityId: user.id,
    summary: "Выход из системы",
  });
  await clearSessionCookie();
  revalidatePath("/", "layout");
  redirect("/login");
}

// ---------------------------------------------------------------------------
// Управление пользователями (только руководитель)
// ---------------------------------------------------------------------------

export async function createUserAction(
  _previous: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const actor = await requireDirector();
  const { errors, fullName, email, password } = validateRegistration(formData);
  const role = readString(formData, "role");
  if (!isRole(role)) errors.role = "Выберите роль";
  const assignedGroupId = role === "VET" ? readInt(formData, "assignedGroupId") : null;

  if (Object.keys(errors).length) return { ok: false, message: "Проверьте поля", errors };

  const duplicate = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (duplicate) return { ok: false, message: "Пользователь с таким email уже существует" };

  const user = await prisma.user.create({
    data: {
      email,
      fullName,
      role: role as Role,
      passwordHash: hashPassword(password),
      assignedGroupId: assignedGroupId ?? null,
    },
  });

  await writeAudit({
    actor,
    action: "USER_CREATE",
    entity: "User",
    entityId: user.id,
    summary: `Создан пользователь ${fullName} · ${roleLabel(user.role as Role)}`,
  });

  revalidatePath("/users");
  return { ok: true, message: `Пользователь ${fullName} создан` };
}

export async function toggleUserAction(formData: FormData): Promise<void> {
  const actor = await requireDirector();
  const id = readInt(formData, "id");
  if (!id || id === actor.id) return;

  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, fullName: true, isActive: true } });
  if (!user) return;

  const updated = await prisma.user.update({
    where: { id },
    data: { isActive: !user.isActive },
    select: { isActive: true },
  });

  await writeAudit({
    actor,
    action: "USER_UPDATE",
    entity: "User",
    entityId: user.id,
    summary: `${updated.isActive ? "Включён" : "Отключён"} доступ пользователя ${user.fullName}`,
  });
  revalidatePath("/users");
}
