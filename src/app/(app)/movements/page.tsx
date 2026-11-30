import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getMovementWorkspace } from "@/lib/queries/workspaces";
import { getFormOptions } from "@/lib/options";
import { Card, CardHeader, Badge, Note } from "@/components/ui";
import { EventForm } from "@/components/EventForm";
import { LiveRefresh } from "@/components/LiveRefresh";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MovementsPage() {
  const user = await requireRole(["DIRECTOR", "ZOOTECHNICIAN", "OPERATOR"], "перемещения");
  const [data, formOptions] = await Promise.all([
    getMovementWorkspace(user.role === "VET" ? user.assignedGroupId : null),
    getFormOptions(user.role === "VET" ? user.assignedGroupId : null),
  ]);
  const options = { groups: data.groups.length ? data.groups : formOptions.groups, bulls: formOptions.bulls, diagnoses: formOptions.diagnoses, drugs: formOptions.drugs, vets: formOptions.vets };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Перемещения</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Переводы между группами</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Перемещение обновляет текущую группу животного (по последней дате) и пересчитывает карантин/госпиталь.</p>
        </div>
        <LiveRefresh intervalMs={20000} label="перемещения live" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card><CardHeader title="Переместить" subtitle="Животное, дата, группа назначения" /><div className="p-5"><EventForm role={user.role} entity="Movement" mode="create" animals={formOptions.animals} options={options} submitLabel="Сохранить перемещение" /></div></Card>
        <Card className="lg:col-span-2"><CardHeader title="Последние перемещения" />
          <div className="table-scroll overflow-x-auto"><table className="table-base min-w-[560px]"><thead><tr><th>Дата</th><th>Животное</th><th>Из</th><th>В</th><th>Причина</th></tr></thead><tbody>{data.recent.map((row) => (
            <tr key={row.id}><td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td><td className="text-[12px]"><Link href={`/animals/${row.animal.inventoryNo}?animal=${row.animal.id}`} className="font-semibold text-ink hover:text-brand-700">№ {row.animal.inventoryNo} {row.animal.name ?? ""}</Link></td><td className="text-[12px] text-muted">{row.fromGroup?.name ?? row.fromRaw ?? "—"}</td><td className="text-[12px] text-muted">{row.toGroup?.name ?? row.toRaw ?? "—"}</td><td className="text-[12px] text-muted">{row.reason ?? "—"}</td></tr>
          ))}</tbody></table></div>
        </Card>
      </div>

      <Card><CardHeader title="Группы стада" subtitle="Активное поголовье по группам" />
        <div className="flex flex-wrap gap-2 p-5">{data.groups.map((group) => <Badge key={group.id} tone="green">{group.name}: {group.count}</Badge>)}</div>
        <div className="border-t border-line/70 px-5 py-3"><Note>Перевод в «Карантин»/«Госпиталь» меняет оперативный статус; выход — обычным перемещением.</Note></div>
      </Card>
    </div>
  );
}
