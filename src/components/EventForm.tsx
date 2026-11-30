"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { createEventAction, updateEventAction, type EventActionState } from "@/lib/actions/events";
import { EMPTY_EVENT_STATE } from "@/lib/action-state";
import { creatableEvents, eventDefinition, EVENT_DEFINITIONS } from "@/lib/events";
import { roleLabel, type Role, type Entity } from "@/lib/roles";
import { CALVING_COURSE_LABELS, VET_TYPES, VET_TYPE_LABELS, DISPOSAL_KIND_LABELS, MOVEMENT_REASONS } from "@/lib/domain";
import type { FormOptions, AnimalOption } from "@/lib/options";

interface EventFormProps {
  mode?: "create" | "update";
  role: Role;
  animal?: { id: number; inventoryNo: number; name?: string | null } | null;
  animals?: AnimalOption[];
  options: Omit<FormOptions, "animals">;
  defaultEntity?: Entity;
  entity?: Entity;
  id?: number;
  values?: Record<string, string>;
  submitLabel?: string;
  cancelHref?: string;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function PendingButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary h-11 px-5" disabled={pending}>
      {pending ? "Сохраняем…" : label}
    </button>
  );
}

function Field({ label, children, error, hint }: { label: string; children: React.ReactNode; error?: string; hint?: string }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-relaxed text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] font-medium text-danger">{error}</span>}
    </label>
  );
}

function Num({ name, value, min, max, step = 1, placeholder, required }: { name: string; value?: string; min?: number; max?: number; step?: number | string; placeholder?: string; required?: boolean }) {
  return <input type="number" name={name} defaultValue={value} min={min} max={max} step={step} placeholder={placeholder} required={required} className="input-base" />;
}

/**
 * Форма внесения/редактирования операционного события.
 *
 * Крупные поля, понятные выпадающие списки из справочников, валидация на
 * клиенте (дата не в будущем, диапазоны чисел) и повторная проверка на сервере.
 * Роль передаётся только для фильтрации доступных типов; право на мутацию
 * проверяется заново в server action.
 */
export function EventForm({
  mode = "create",
  role,
  animal,
  animals,
  options,
  defaultEntity,
  entity: fixedEntity,
  id,
  values = {},
  submitLabel,
  cancelHref,
}: EventFormProps) {
  const action = mode === "create" ? createEventAction : updateEventAction;
  const [state, formAction] = useActionState(action, EMPTY_EVENT_STATE);
  const current = state as EventActionState;
  const errors = current.errors ?? {};

  const available = useMemo(() => {
    if (mode === "update") return EVENT_DEFINITIONS.filter((item) => item.entity === fixedEntity);
    return creatableEvents(role);
  }, [mode, fixedEntity, role]);

  const [entity, setEntity] = useState<Entity>(fixedEntity ?? defaultEntity ?? available[0]?.entity ?? "MilkTest");
  const definition = eventDefinition(entity) ?? EVENT_DEFINITIONS[0];
  const v = (key: string) => values[key] ?? "";
  const maxDate = today();

  if (!available.length) {
    return <p className="text-[12px] text-muted">У роли «{roleLabel(role)}» нет права добавлять события.</p>;
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="entity" value={entity} />
      {mode === "update" && id && <input type="hidden" name="id" value={id} />}

      {mode === "create" && !animal && (
        <Field label="Животное" error={errors.animalId}>
          <select name="animalId" required className="input-base h-12" defaultValue="">
            <option value="" disabled>Выберите животное…</option>
            {(animals ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                № {item.inventoryNo} · {item.name ?? "без клички"} · {item.groupName ?? "без группы"}
              </option>
            ))}
          </select>
        </Field>
      )}

      {mode === "create" && animal && <input type="hidden" name="animalId" value={animal.id} />}

      {mode === "create" && available.length > 1 && (
        <Field label="Тип события" error={errors.entity}>
          <select className="input-base h-12" value={entity} onChange={(event) => setEntity(event.target.value as Entity)}>
            {available.map((item) => (
              <option key={item.entity} value={item.entity}>{item.label}</option>
            ))}
          </select>
        </Field>
      )}

      {mode === "update" && (
        <p className="rounded-lg bg-canvas px-3 py-2 text-[12px] text-muted">Редактирование: {definition.label}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Общее */}
        <Field label={entity === "Disposal" ? "Дата выбытия" : "Дата события"} error={errors.date}>
          <input type="date" name="date" required max={maxDate} defaultValue={v("date") || maxDate} className="input-base" />
        </Field>

        {/* Осеменение */}
        {entity === "Insemination" && (
          <>
            <Field label="Бык (из справочника)" error={errors.bullId}>
              <select name="bullId" className="input-base" defaultValue={v("bullId")}>
                <option value="">— без привязки к быку —</option>
                {options.bulls.map((bull) => (
                  <option key={bull.id} value={bull.id}>{bull.code}{bull.name ? ` · ${bull.name}` : ""}</option>
                ))}
              </select>
            </Field>
            <Field label="Результат" error={errors.result}>
              <select name="result" className="input-base" defaultValue={v("result") || "UNKNOWN"}>
                <option value="UNKNOWN">Нет данных / ждём УЗИ</option>
                <option value="PREGNANT">Стельная</option>
                <option value="OPEN">Яловая</option>
              </select>
            </Field>
            <Field label="Дата УЗИ" hint="Не раньше осеменения и не в будущем" error={errors.ultrasoundDate}>
              <input type="date" name="ultrasoundDate" max={maxDate} defaultValue={v("ultrasoundDate")} className="input-base" />
            </Field>
            <Field label="Техник">
              <input name="technician" defaultValue={v("technician")} className="input-base" placeholder="ФИО" />
            </Field>
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink sm:col-span-2">
              <input type="checkbox" name="sexedSemen" defaultChecked={v("sexedSemen") === "1"} className="h-4 w-4 accent-brand-700" />
              Семя с заданным полом
            </label>
          </>
        )}

        {/* Отёл */}
        {entity === "Calving" && (
          <>
            <Field label="Номер лактации" error={errors.lactationNo}><Num name="lactationNo" value={v("lactationNo")} min={1} max={20} placeholder="1" /></Field>
            <Field label="Ход отёла" error={errors.course}>
              <select name="course" className="input-base" defaultValue={v("course") || "UNKNOWN"}>
                {Object.entries(CALVING_COURSE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </Field>
            <Field label="Пол телёнка" error={errors.calfSex}>
              <select name="calfSex" className="input-base" defaultValue={v("calfSex") || "UNKNOWN"}>
                <option value="UNKNOWN">Не указан</option><option value="FEMALE">Тёлочка</option><option value="MALE">Бычок</option>
              </select>
            </Field>
            <Field label="Вес телёнка, кг" error={errors.calfWeightKg}><Num name="calfWeightKg" value={v("calfWeightKg")} min={0} max={120} step={0.1} /></Field>
            <Field label="Инв. № телёнка (если есть)" error={errors.calfInventoryNo}><Num name="calfInventoryNo" value={v("calfInventoryNo")} min={1} /></Field>
            <Field label="Примечание" error={errors.notes}><input name="notes" defaultValue={v("notes")} className="input-base" /></Field>
          </>
        )}

        {/* Контрольная дойка */}
        {entity === "MilkTest" && (
          <>
            <Field label="Надой, кг" hint="От 0 до 80 кг" error={errors.milkKg}><Num name="milkKg" value={v("milkKg")} min={0} max={80} step={0.1} required /></Field>
            <Field label="Жир, %" error={errors.fatPct}><Num name="fatPct" value={v("fatPct")} min={0} max={15} step={0.01} /></Field>
            <Field label="Белок, %" error={errors.proteinPct}><Num name="proteinPct" value={v("proteinPct")} min={0} max={15} step={0.01} /></Field>
            <Field label="SCC, тыс./мл" hint="Порог мастита — 400" error={errors.scc}><Num name="scc" value={v("scc")} min={0} max={10000} /></Field>
            <Field label="DIM" hint="Дней в лактации" error={errors.dim}><Num name="dim" value={v("dim")} min={0} max={999} /></Field>
          </>
        )}

        {/* Ветжурнал */}
        {entity === "MedicalRecord" && (
          <>
            <Field label="Диагноз (из справочника)" error={errors.diagnosisId}>
              <select name="diagnosisId" className="input-base" defaultValue={v("diagnosisId")}>
                <option value="">— не выбрано —</option>
                {options.diagnoses.map((diagnosis) => <option key={diagnosis.id} value={diagnosis.id}>{diagnosis.name}</option>)}
              </select>
            </Field>
            <Field label="Препарат" hint="Можно выбрать из подсказки или вписать" error={errors.drug}>
              <input name="drug" list="drugs-list" defaultValue={v("drug")} className="input-base" />
              <datalist id="drugs-list">{options.drugs.map((drug) => <option key={drug} value={drug} />)}</datalist>
            </Field>
            <Field label="Дозировка" hint="например, 5 мл"><input name="dose" defaultValue={v("dose")} className="input-base" /></Field>
            <Field label="Путь введения" hint="в/м, в/в, местно, внутрь"><input name="route" defaultValue={v("route")} className="input-base" /></Field>
            <Field label="Курс, дней" error={errors.courseDays}><Num name="courseDays" value={v("courseDays")} min={0} max={60} /></Field>
            <Field label="Ожидание молока, дней" hint="Автообновит срок непригодности молока" error={errors.milkWithdrawalDays}><Num name="milkWithdrawalDays" value={v("milkWithdrawalDays")} min={0} max={60} /></Field>
            <Field label="Ветврач"><input name="vetName" defaultValue={v("vetName")} className="input-base" placeholder="ФИО" /></Field>
            <Field label="Примечание" error={errors.note}><input name="note" defaultValue={v("note")} className="input-base" /></Field>
          </>
        )}

        {/* Ветмероприятие */}
        {entity === "VetEvent" && (
          <>
            <Field label="Мероприятие" error={errors.type}>
              <select name="type" className="input-base" defaultValue={v("type") || "OTHER"}>
                {VET_TYPES.map((type) => <option key={type} value={type}>{VET_TYPE_LABELS[type]}</option>)}
              </select>
            </Field>
            <Field label="Метод"><input name="method" defaultValue={v("method")} className="input-base" placeholder="например, в/м" /></Field>
            <Field label="Серия"><input name="series" defaultValue={v("series")} className="input-base" /></Field>
            <Field label="Результат" error={errors.result}>
              <select name="result" className="input-base" defaultValue={v("result") || "UNKNOWN"}>
                <option value="UNKNOWN">Не указан</option><option value="NEGATIVE">Отрицательно</option><option value="POSITIVE">Положительно</option><option value="NA">Неприменимо</option>
              </select>
            </Field>
          </>
        )}

        {/* Перемещение */}
        {entity === "Movement" && (
          <>
            <Field label="Группа назначения" error={errors.toGroupId}>
              <select name="toGroupId" required className="input-base" defaultValue={v("toGroupId")}>
                <option value="" disabled>Выберите группу…</option>
                {options.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </Field>
            <Field label="Причина" error={errors.reason}>
              <input name="reason" list="movement-reasons" defaultValue={v("reason")} className="input-base" />
              <datalist id="movement-reasons">{MOVEMENT_REASONS.map((reason) => <option key={reason} value={reason} />)}</datalist>
            </Field>
          </>
        )}

        {/* Выбытие */}
        {entity === "Disposal" && (
          <>
            <Field label="Вид выбытия" error={errors.kind}>
              <select name="kind" className="input-base" defaultValue={v("kind") || "OTHER"}>
                {Object.entries(DISPOSAL_KIND_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </Field>
            <Field label="Живой вес, кг" error={errors.liveWeightKg}><Num name="liveWeightKg" value={v("liveWeightKg")} min={0} max={1500} step={0.5} /></Field>
            <Field label="Причина" error={errors.reason}><input name="reason" defaultValue={v("reason")} className="input-base" /></Field>
            <Field label="Номер акта" error={errors.actNo}><input name="actNo" defaultValue={v("actNo")} className="input-base" /></Field>
          </>
        )}
      </div>

      {current.message && (
        <p className={`rounded-lg px-3 py-2 text-[12px] font-medium ${current.ok ? "bg-brand-100 text-brand-800" : "bg-danger-soft text-danger"}`} role="status">
          {current.message}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line/70 pt-4">
        <PendingButton label={submitLabel ?? (mode === "create" ? "Добавить событие" : "Сохранить изменения")} />
        {cancelHref && <Link href={cancelHref} className="btn-secondary h-11 px-4">Отмена</Link>}
      </div>
    </form>
  );
}
