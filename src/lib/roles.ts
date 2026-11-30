/**
 * Ролевая модель BoviID.
 *
 * Здесь два независимых слоя:
 *  1. Навигация и фокус интерфейса (SECTION_ACCESS) — что показывать первым.
 *  2. Права на мутации (PERMISSIONS) — что роль физически может создать,
 *     изменить или удалить. Второй слой проверяется на сервере в каждой
 *     server action; middleware закрывает маршруты, но не заменяет проверку
 *     прав на конкретной сущности.
 */

export const ROLES = [
  {
    id: "DIRECTOR",
    label: "Руководитель",
    short: "РУК",
    hint: "Полный доступ, аудит и управление пользователями",
    tone: "green",
  },
  {
    id: "VET",
    label: "Ветврач",
    short: "ВЕТ",
    hint: "Ветжурнал, обработки, ограничения по молоку",
    tone: "red",
  },
  {
    id: "ZOOTECHNICIAN",
    label: "Зоотехник",
    short: "ЗОО",
    hint: "Осеменения, отёлы, перемещения",
    tone: "blue",
  },
  {
    id: "OPERATOR",
    label: "Оператор",
    short: "ОП",
    hint: "Контрольные дойки и перемещения",
    tone: "amber",
  },
] as const;

export type Role = (typeof ROLES)[number]["id"];

export function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role.id === value);
}

export function resolveRole(value: unknown): Role {
  return isRole(value) ? value : "OPERATOR";
}

export function roleLabel(role: Role): string {
  return ROLES.find((item) => item.id === role)?.label ?? "Оператор";
}

export function roleShort(role: Role): string {
  return ROLES.find((item) => item.id === role)?.short ?? "ОП";
}

export function roleHint(role: Role): string {
  return ROLES.find((item) => item.id === role)?.hint ?? "";
}

export function roleTone(role: Role): "green" | "red" | "blue" | "amber" {
  return (ROLES.find((item) => item.id === role)?.tone ?? "amber") as
    | "green"
    | "red"
    | "blue"
    | "amber";
}

export type Section =
  | "reproduction"
  | "milk"
  | "medical"
  | "drugDetails"
  | "vetPlan"
  | "movements"
  | "lineage"
  | "dataQuality"
  | "calvings";

/**
 * Фокус интерфейса. Это не права: даже если блок скрыт, серверная проверка
 * прав на мутацию всё равно выполняется отдельно.
 */
const SECTION_ACCESS: Record<Role, Record<Section, boolean>> = {
  DIRECTOR: {
    reproduction: true,
    milk: true,
    medical: true,
    drugDetails: true,
    vetPlan: true,
    movements: true,
    lineage: true,
    dataQuality: true,
    calvings: true,
  },
  VET: {
    reproduction: true,
    milk: true,
    medical: true,
    drugDetails: true,
    vetPlan: true,
    movements: true,
    lineage: true,
    dataQuality: true,
    calvings: true,
  },
  ZOOTECHNICIAN: {
    reproduction: true,
    milk: true,
    medical: false,
    drugDetails: false,
    vetPlan: true,
    movements: true,
    lineage: true,
    dataQuality: true,
    calvings: true,
  },
  OPERATOR: {
    reproduction: false,
    milk: true,
    medical: false,
    drugDetails: false,
    vetPlan: false,
    movements: true,
    lineage: false,
    dataQuality: false,
    calvings: false,
  },
};

export function canSee(role: Role, section: Section): boolean {
  return SECTION_ACCESS[role][section];
}

/** Блоки, которые для роли подсвечиваются зелёным акцентом. */
export function isFocus(role: Role, section: Section): boolean {
  if (role === "DIRECTOR") return section === "dataQuality";
  if (role === "VET") return section === "medical" || section === "vetPlan";
  if (role === "ZOOTECHNICIAN")
    return section === "reproduction" || section === "milk" || section === "calvings";
  return section === "milk" || section === "movements";
}

// ---------------------------------------------------------------------------
// Матрица прав на мутации
// ---------------------------------------------------------------------------

export type Entity =
  | "Animal"
  | "Insemination"
  | "Calving"
  | "MilkTest"
  | "MedicalRecord"
  | "VetEvent"
  | "Movement"
  | "Disposal"
  | "User"
  | "Task";

export type AccessAction = "read" | "create" | "update" | "delete";

type PermissionSet = Partial<Record<Entity, AccessAction[]>>;

const ALL: AccessAction[] = ["read", "create", "update", "delete"];

/**
 * DIRECTOR — полный CRUD по всем сущностям.
 * VET — только ветжурнал и ветмероприятия (create/update), без удаления.
 * ZOOTECHNICIAN — осеменения, отёлы, перемещения (create/update), без удаления.
 * OPERATOR — только создание контрольных доек и перемещений; удалять нельзя.
 */
const PERMISSIONS: Record<Role, PermissionSet> = {
  DIRECTOR: {
    Animal: ALL,
    Insemination: ALL,
    Calving: ALL,
    MilkTest: ALL,
    MedicalRecord: ALL,
    VetEvent: ALL,
    Movement: ALL,
    Disposal: ALL,
    User: ALL,
    Task: ALL,
  },
  VET: {
    Animal: ["read"],
    Insemination: ["read"],
    Calving: ["read"],
    MilkTest: ["read"],
    MedicalRecord: ["read", "create", "update"],
    VetEvent: ["read", "create", "update"],
    Movement: ["read"],
    Disposal: ["read"],
    Task: ["read"],
  },
  ZOOTECHNICIAN: {
    Animal: ["read"],
    Insemination: ["read", "create", "update"],
    Calving: ["read", "create", "update"],
    MilkTest: ["read"],
    MedicalRecord: ["read"],
    VetEvent: ["read"],
    Movement: ["read", "create", "update"],
    Disposal: ["read"],
    Task: ["read"],
  },
  OPERATOR: {
    Animal: ["read"],
    Insemination: ["read"],
    Calving: ["read"],
    MilkTest: ["read", "create"],
    MedicalRecord: [],
    VetEvent: [],
    Movement: ["read", "create"],
    Disposal: [],
  },
};

export function can(role: Role, entity: Entity, action: AccessAction): boolean {
  return PERMISSIONS[role][entity]?.includes(action) ?? false;
}

/** Может ли роль создавать хотя бы один тип операционных событий. */
export function canCreateAnyEvent(role: Role): boolean {
  return (["Insemination", "Calving", "MilkTest", "MedicalRecord", "VetEvent", "Movement", "Disposal"] as Entity[]).some(
    (entity) => can(role, entity, "create"),
  );
}

export const ENTITY_LABELS: Record<Entity, string> = {
  Animal: "Животное",
  Insemination: "Осеменение",
  Calving: "Отёл",
  MilkTest: "Контрольная дойка",
  MedicalRecord: "Ветжурнал",
  VetEvent: "Ветмероприятие",
  Movement: "Перемещение",
  Disposal: "Выбытие",
  User: "Пользователь",
  Task: "Задача",
};

/** Человекочитаемое название действия для журнала аудита. */
export const ACTION_LABELS: Record<string, string> = {
  CREATE: "добавил(а)",
  UPDATE: "изменил(а)",
  DELETE: "удалил(а)",
  REVERT: "отменил(а)",
  LOGIN: "вошёл(ла) в систему",
  LOGOUT: "вышел(а) из системы",
  REGISTER: "зарегистрировал(а) пользователя",
  USER_CREATE: "создал(а) пользователя",
  USER_UPDATE: "изменил(а) пользователя",
};
