import { requireUser } from "@/lib/auth/session";
import { getFormOptions } from "@/lib/options";
import { getOperatorWorkspace } from "@/lib/queries/workspaces";
import { EventForm } from "@/components/EventForm";
import { Card, CardHeader, Badge, Note } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { HEALTH_STATUS_LABELS, HEALTH_STATUS_TONES } from "@/lib/domain";

/**
 * Упрощённый экран оператора: две огромные функции — создать контрольную
 * дойку и перемещение. Нет аналитики, нет удаления. Серверная проверка прав
 * всё равно повторяется в server action.
 */
export async function OperatorDashboard() {
  const user = await requireUser();
  const [workspace, formOptions] = await Promise.all([
    getOperatorWorkspace(user.assignedGroupId),
    getFormOptions(user.assignedGroupId),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Оператор</p>
        <h1 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-ink">Рабочее место ввода данных</h1>
        <p className="mt-1 text-sm text-muted">
          {workspace.groupName ? `Текущая группа: ${workspace.groupName}. ` : ""}
          Вносите контрольные дойки и перемещения. Удалять записи нельзя; исправления вносит руководитель или ответственный сотрудник.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Контрольная дойка" subtitle="Надой, жир, белок, SCC" />
          <div className="p-5">
            <EventForm
              role={user.role}
              entity="MilkTest"
              mode="create"
              animals={formOptions.animals}
              options={{ groups: formOptions.groups, bulls: formOptions.bulls, diagnoses: formOptions.diagnoses, drugs: formOptions.drugs, vets: formOptions.vets }}
              submitLabel="Сохранить дойку"
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Перемещение" subtitle="Перевод между группами" />
          <div className="p-5">
            <EventForm
              role={user.role}
              entity="Movement"
              mode="create"
              animals={formOptions.animals}
              options={{ groups: formOptions.groups, bulls: formOptions.bulls, diagnoses: formOptions.diagnoses, drugs: formOptions.drugs, vets: formOptions.vets }}
              submitLabel="Сохранить перемещение"
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Последние дойки" />
          <ul className="divide-y divide-line/70">
            {workspace.recentMilk.map((row) => (
              <li key={row.id} className="flex items-center justify-between px-5 py-2.5 text-[12px]">
                <span className="font-mono text-ink">№ {row.animal.inventoryNo} {row.animal.name ?? ""}</span>
                <span className="text-muted">{row.milkKg ?? "—"} кг · {formatDate(row.date)}</span>
              </li>
            ))}
            {!workspace.recentMilk.length && <p className="px-5 py-4 text-[12px] text-muted">Пока пусто.</p>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Последние перемещения" />
          <ul className="divide-y divide-line/70">
            {workspace.recentMovements.map((row) => (
              <li key={row.id} className="flex items-center justify-between px-5 py-2.5 text-[12px]">
                <span className="font-mono text-ink">№ {row.animal.inventoryNo} {row.animal.name ?? ""}</span>
                <span className="text-muted">→ {row.toGroup?.name ?? "—"} · {formatDate(row.date)}</span>
              </li>
            ))}
            {!workspace.recentMovements.length && <p className="px-5 py-4 text-[12px] text-muted">Пока пусто.</p>}
          </ul>
        </Card>
      </div>

      {workspace.animals.length > 0 && (
        <Card>
          <CardHeader title="Животные в группе" subtitle={workspace.groupName ?? undefined} />
          <div className="flex max-h-72 flex-wrap gap-2 overflow-y-auto p-5">
            {workspace.animals.map((animal) => (
              <span key={animal.id} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px]">
                <span className="font-mono font-semibold text-ink">№ {animal.inventoryNo}</span>
                <span className="text-muted">{animal.name ?? ""}</span>
                <Badge tone={(HEALTH_STATUS_TONES[animal.healthStatus] ?? "gray") as "green" | "red" | "amber" | "gray"}>
                  {HEALTH_STATUS_LABELS[animal.healthStatus] ?? animal.healthStatus}
                </Badge>
              </span>
            ))}
          </div>
        </Card>
      )}

      <Note>Права проверяются на сервере для каждой операции. Если кнопка не работает — обновите страницу или обратитесь к руководителю.</Note>
    </div>
  );
}
