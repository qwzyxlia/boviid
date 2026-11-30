import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getInseminationWorkspace } from "@/lib/queries/workspaces";
import { getFormOptions } from "@/lib/options";
import { Card, CardHeader, Badge, Note } from "@/components/ui";
import { EventForm } from "@/components/EventForm";
import { LiveRefresh } from "@/components/LiveRefresh";
import { formatDate, formatPercent } from "@/lib/format";
import { PREGNANCY_LABELS } from "@/lib/domain";

export const dynamic = "force-dynamic";

export default async function InseminationsPage() {
  const user = await requireRole(["DIRECTOR", "ZOOTECHNICIAN"], "осеменения");
  const [data, formOptions] = await Promise.all([getInseminationWorkspace(), getFormOptions()]);
  const options = { groups: formOptions.groups, bulls: data.bulls.length ? data.bulls : formOptions.bulls, diagnoses: formOptions.diagnoses, drugs: formOptions.drugs, vets: formOptions.vets };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Зоотехник · репродукция</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Осеменения</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Осеменения, результаты УЗИ и справочник быков. Внесение создаёт запись в Insemination и пишет аудит.</p>
        </div>
        <LiveRefresh intervalMs={20000} label="осеменения live" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">За 30 дней</p><p className="mt-1 text-2xl font-bold text-ink">{data.stats.last30days}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Стельность</p><p className="mt-1 text-2xl font-bold text-brand-700">{formatPercent(data.stats.pregnantShare, 1)}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Проверено УЗИ</p><p className="mt-1 text-2xl font-bold text-ink">{data.stats.checked}</p></Card>
        <Card className="p-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Быки</p><p className="mt-1 text-2xl font-bold text-ink">{options.bulls.length}</p></Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card><CardHeader title="Добавить осеменение" subtitle="Выберите корову, дату, быка и результат" /><div className="p-5"><EventForm role={user.role} entity="Insemination" mode="create" animals={formOptions.animals} options={options} submitLabel="Сохранить осеменение" /></div></Card>
        <Card className="lg:col-span-2"><CardHeader title="Последние осеменения" />
          <div className="table-scroll overflow-x-auto"><table className="table-base min-w-[560px]"><thead><tr><th>Дата</th><th>Животное</th><th>Бык</th><th>Группа</th><th className="text-right">Результат</th></tr></thead><tbody>{data.recent.map((row) => (
            <tr key={row.id}><td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td><td className="text-[12px]"><Link href={`/animals/${row.animal.inventoryNo}?animal=${row.animal.id}`} className="font-semibold text-ink hover:text-brand-700">№ {row.animal.inventoryNo} {row.animal.name ?? ""}</Link></td><td className="text-[12px] text-muted">{row.bull?.name ?? row.bull?.code ?? "—"}</td><td className="text-[12px] text-muted">{row.animal.group?.name ?? "—"}</td><td className="text-right"><Badge tone={row.result === "PREGNANT" ? "green" : row.result === "OPEN" ? "red" : "gray"}>{PREGNANCY_LABELS[row.result] ?? "—"}</Badge></td></tr>
          ))}</tbody></table></div>
        </Card>
      </div>

      <Card id="uzi"><CardHeader title="Контрольное УЗИ" subtitle="Осеменение >32 дня без результата" /><Note>Откройте паспорт коровы и отредактируйте осеменение, указав результат «Стельная» или «Яловая» и дату УЗИ.</Note></Card>
    </div>
  );
}
