import type { Entity, Role } from "./roles";
import { can } from "./roles";

/**
 * Операционные события, которые можно внести через интерфейс.
 * Один и тот же список используется формами, таймлайном и журналом аудита.
 */
export type EventKind =
  | "insemination"
  | "calving"
  | "milk"
  | "medical"
  | "vet"
  | "movement"
  | "disposal";

export interface EventDefinition {
  kind: EventKind;
  entity: Entity;
  label: string;
  shortLabel: string;
  tone: "green" | "red" | "amber" | "blue" | "gray";
  icon: "dna" | "calf" | "milk" | "syringe" | "shield" | "pin" | "exit";
}

export const EVENT_DEFINITIONS: EventDefinition[] = [
  {
    kind: "insemination",
    entity: "Insemination",
    label: "Осеменение",
    shortLabel: "Осеменение",
    tone: "blue",
    icon: "dna",
  },
  {
    kind: "calving",
    entity: "Calving",
    label: "Отёл",
    shortLabel: "Отёл",
    tone: "green",
    icon: "calf",
  },
  {
    kind: "milk",
    entity: "MilkTest",
    label: "Контрольная дойка",
    shortLabel: "Дойка",
    tone: "blue",
    icon: "milk",
  },
  {
    kind: "medical",
    entity: "MedicalRecord",
    label: "Ветжурнал: диагноз и лечение",
    shortLabel: "Лечение",
    tone: "red",
    icon: "syringe",
  },
  {
    kind: "vet",
    entity: "VetEvent",
    label: "Ветмероприятие",
    shortLabel: "Обработка",
    tone: "amber",
    icon: "shield",
  },
  {
    kind: "movement",
    entity: "Movement",
    label: "Перемещение между группами",
    shortLabel: "Перемещение",
    tone: "gray",
    icon: "pin",
  },
  {
    kind: "disposal",
    entity: "Disposal",
    label: "Выбытие животного",
    shortLabel: "Выбытие",
    tone: "red",
    icon: "exit",
  },
];

export function eventDefinition(entity: Entity): EventDefinition | undefined {
  return EVENT_DEFINITIONS.find((item) => item.entity === entity);
}

export function entityFromKind(kind: string): Entity | null {
  return EVENT_DEFINITIONS.find((item) => item.kind === kind)?.entity ?? null;
}

/** Какие типы событий роль может создавать — для селектора в форме. */
export function creatableEvents(role: Role): EventDefinition[] {
  return EVENT_DEFINITIONS.filter((definition) => can(role, definition.entity, "create"));
}
