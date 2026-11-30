import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { can } from "@/lib/roles";
import { getVetWorkspace } from "@/lib/queries/workspaces";
import { getFormOptions } from "@/lib/options";
import { Card, CardHeader, Badge, Note, EmptyState } from "@/components/ui";
import { EventForm } from "@/components/EventForm";
import { LiveRefresh } from "@/components/LiveRefresh";
import { formatDate } from "@/lib/format";
import { DIAGNOSIS_CATEGORY_LABELS, VET_TYPE_LABELS, type VetType, HEALTH_STATUS_LABELS, HEALTH_STATUS_TONES } from "@/lib/domain";

export const dynamic = "force-dynamic";

export default async function VetPage() {
  const user = await requireRole(["DIRECTOR", "VET"], "ветеринария");
  const [data, formOptions] = await Promise.all([
    getVetWorkspace(user.assignedGroupId),
    getFormOptions(user.assignedGroupId),
  ]);
  const options = { groups: formOptions.groups, bulls: formOptions.bulls, diagnoses: formOptions.diagnoses, drugs: formOptions.drugs, vets: formOptions.vets };
  const canMedical = can(user.role, "MedicalRecord", "create");
  const canVetEvent = can(user.role, "VetEvent", "create");

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Ветеринария{user.assignedGroupName ? ` · ${user.assignedGroupName}` : ""}</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Здоровье и обработки</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Карантин, лечение, ожидание молока, контрольное УЗИ и план мероприятий. Внесение проверяется по роли и закреплённой группе.</p>
        </div>
        <LiveRefresh intervalMs={20000} label="срочные задачи live" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Лечение</p><p className="mt-1 text-2xl font-bold text-warning">{data.counts.treatment}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Карантин</p><p className="mt-1 text-2xl font-bold text-danger">{data.counts.quarantine}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Наблюдение</p><p className="mt-1 text-2xl font-bold text-ink">{data.counts.observation}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Ожидание молока</p><p className="mt-1 text-2xl font-bold text-warning">{data.counts.withdrawal}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Просрочено</p><p className="mt-1 text-2xl font-bold text-danger">{data.counts.overdue}</p></Card>
      </div>

      {data.alerts.length > 0 && (
        <Card><CardHeader title="Срочные задачи" /><div className="grid gap-2 p-5 sm:grid-cols-2">{data.alerts.map((alert) => (
          <Link key={alert.id} href={alert.href} className={`focus-ring rounded-xl border p-3 ${alert.tone === "red" ? "border-danger/30 bg-danger-soft" : alert.tone === "amber" ? "border-warning/30 bg-warning-soft" : "border-info/30 bg-info-soft"}`}>
            <p className="text-[12px] font-semibold text-ink">{alert.title}</p><p className="mt-1 text-[11px] text-muted">{alert.detail}</p>
          </Link>
        ))}</div></Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Форма ветжурнала */}
        {canMedical && (
          <Card><CardHeader title="Добавить ветжурнал" subtitle="Диагноз из справочника, препарат, доза, курс, ожидание молока" /><div className="p-5"><EventForm role={user.role} entity="MedicalRecord" mode="create" animals={formOptions.animals} options={options} submitLabel="Сохранить в ветжурнал" /></div></Card>
        )}
        {canVetEvent && (
          <Card><CardHeader title="Добавить ветмероприятие" subtitle="Туберкулинизация, бруцеллёз, ящур, сибирская язва…" /><div className="p-5"><EventForm role={user.role} entity="VetEvent" mode="create" animals={formOptions.animals} options={options} submitLabel="Сохранить мероприятие" /></div></Card>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card id="attention"><CardHeader title="Требуют внимания" subtitle="Лечение / карантин / наблюдение" /><ul className="divide-y divide-line/70">{data.attention.length ? data.attention.map((row) => (
          <li key={row.id}><Link href={`/animals/${row.inventoryNo}?animal=${row.id}`} className="focus-ring flex items-center justify-between px-5 py-2.5 hover:bg-canvas/60"><span className="min-w-0"><span className="block truncate text-[12px] font-semibold text-ink">№ {row.inventoryNo} {row.name ?? ""}</span><span className="block truncate text-[11px] text-muted">{row.group?.name ?? ""}</span></span><Badge tone={(HEALTH_STATUS_TONES[row.healthStatus] ?? "amber") as "green" | "red" | "amber" | "gray"}>{HEALTH_STATUS_LABELS[row.healthStatus] ?? row.healthStatus}</Badge></Link></li>
        )) : <li className="px-5 py-4 text-[12px] text-muted">Никого в лечении.</li>}</ul></Card>

        <Card><CardHeader title="Контрольное УЗИ" subtitle="Осеменение >32 дня без результата" /><ul className="divide-y divide-line/70">{data.uziDue.length ? data.uziDue.map((row) => (
          <li key={row.animalId}><Link href={`/animals/${row.inventoryNo}`} className="focus-ring flex items-center justify-between px-5 py-2.5 hover:bg-canvas/60"><span className="truncate text-[12px] font-semibold text-ink">№ {row.inventoryNo} {row.name ?? ""}</span><span className="text-[11px] text-muted">{row.days} дн.</span></Link></li>
        )) : <li className="px-5 py-4 text-[12px] text-muted">Нет животных, ожидающих УЗИ.</li>}</ul></Card>
      </div>

      <Card id="plan"><CardHeader title="План мероприятий" subtitle="Ближайшие и просроченные (последний факт + интервал)" /><ul className="divide-y divide-line/70">{data.plan.length ? data.plan.map((row) => (
          <li key={`${row.animalId}-${row.type}`}><Link href={`/animals/${row.animalId}`} className="focus-ring flex items-center justify-between px-5 py-2.5 hover:bg-canvas/60"><span className="truncate text-[12px] font-semibold text-ink">{VET_TYPE_LABELS[row.type] ?? row.type}</span><span className={`text-[11px] ${row.days < 0 ? "text-danger" : "text-muted"}`}>{formatDate(row.due)} · {row.days < 0 ? `${Math.abs(row.days)} дн. назад` : `через ${row.days} дн.`}</span></Link></li>
        )) : <li className="px-5 py-4 text-[12px] text-muted">Нет просроченных или скорых мероприятий.</li>}</ul><div className="border-t border-line/70 px-5 py-3"><Note>Это прогноз, а не загруженный ветплан: due = max(VetEvent.date) + нормативный интервал.</Note></div></Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader title="Последний ветжурнал" /><ul className="divide-y divide-line/70">{data.recentMedical.map((row) => (
          <li key={row.id}><Link href={row.animal ? `/animals/${row.animal.inventoryNo}?animal=${row.animal.id}` : "#"} className="focus-ring block px-5 py-2.5 hover:bg-canvas/60"><p className="text-[12px] font-semibold text-ink">{row.diagnosis?.name ?? row.diagnosisRaw ?? "диагноз ?"} {row.animal ? `· № ${row.animal.inventoryNo}` : ""}</p><p className="text-[11px] text-muted">{[row.drug, row.dose, row.animal?.name].filter(Boolean).join(" · ") || formatDate(row.date)} · {formatDate(row.date)}</p>{row.diagnosis && <span className="text-[10px] text-muted">{DIAGNOSIS_CATEGORY_LABELS[row.diagnosis.category] ?? ""}</span>}</Link></li>
        ))}</ul></Card>
        <Card><CardHeader title="Последние мероприятия" /><ul className="divide-y divide-line/70">{data.recentVet.map((row) => (
          <li key={row.id}><Link href={row.animal ? `/animals/${row.animal.inventoryNo}?animal=${row.animal.id}` : "#"} className="focus-ring block px-5 py-2.5 hover:bg-canvas/60"><p className="text-[12px] font-semibold text-ink">{VET_TYPE_LABELS[row.type as VetType] ?? row.type} {row.animal ? `· № ${row.animal.inventoryNo}` : ""}</p><p className="text-[11px] text-muted">{formatDate(row.date)} · {row.result}</p></Link></li>
        ))}</ul></Card>
      </div>

      {!data.recentMedical.length && !data.recentVet.length && <Card><EmptyState title="Ветеринарная история пока пуста" description="Данные из Excel будут здесь после импорта." /></Card>}
    </div>
  );
}

function awaitNeedsPlan(days: number) { return days < 0; }
