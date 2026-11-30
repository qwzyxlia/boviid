import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getDashboardData, type DashboardAlert } from "@/lib/queries";
import { getRecentAudit } from "@/lib/queries/audit";
import { can, canSee, roleLabel, type Role } from "@/lib/roles";
import { Card, CardHeader, Stat, Badge, Note, LinkButton, EmptyState } from "@/components/ui";
import { MilkTrendChart, PregnancyDonut, GroupBars } from "@/components/charts";
import { AuditFeed } from "@/components/AuditFeed";
import { LiveRefresh } from "@/components/LiveRefresh";
import { OperatorDashboard } from "@/components/OperatorDashboard";
import { formatDate, formatNumber, formatPercent, formatKg, pluralWord } from "@/lib/format";

export const dynamic = "force-dynamic";

const FOCUS: Record<Role, { title: string; text: string }> = {
  DIRECTOR: {
    title: "Фокус руководителя: реальное время и контроль",
    text: "KPI по стаду, алерты, журнал аудита, качество данных. Любую ошибочную запись сотрудника можно исправить или отменить.",
  },
  VET: {
    title: "Фокус ветврача: здоровье и обработки",
    text: "Карантин, лечение, срок ожидания молока, контрольное УЗИ и просроченные ветмероприятия подсвечены первыми.",
  },
  ZOOTECHNICIAN: {
    title: "Фокус зоотехника: воспроизводство и продуктивность",
    text: "Стельность, осеменения, отёлы, группы и удой. Вносить можно прямо из паспорта коровы.",
  },
  OPERATOR: { title: "Оператор", text: "Контрольные дойки и перемещения." },
};

const ALERT_TONES: Record<string, string> = {
  red: "border-danger/30 bg-danger-soft",
  amber: "border-warning/30 bg-warning-soft",
  green: "border-brand-300 bg-brand-50",
  blue: "border-info/30 bg-info-soft",
};

/** Карточка автоматического алерта. */
function AlertCard({ alert }: { alert: DashboardAlert }) {
  return (
    <Link href={alert.href} className={`focus-ring block rounded-xl border p-3.5 transition-colors hover:shadow-card ${ALERT_TONES[alert.tone] ?? ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-semibold leading-snug text-ink">{alert.title}</p>
        <Badge tone={alert.tone === "green" ? "green" : alert.tone === "red" ? "red" : alert.tone === "blue" ? "blue" : "amber"}>{alert.badge}</Badge>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{alert.detail}</p>
    </Link>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const role = user.role;

  if (role === "OPERATOR") return <OperatorDashboard />;

  const data = await getDashboardData();
  const kpi = data.kpi;
  // Роль Руководителя видит журнал аудита в реальном времени и кнопку отмены.
  const recentAudit = role === "DIRECTOR" ? await getRecentAudit(8) : [];
  const focus = FOCUS[role];
  const showMedical = canSee(role, "medical");

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{roleLabel(role)} · данные обновлены {data.asOf ? formatDate(data.asOf) : "—"}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-ink">Дашборд · Картина по стаду</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
            Сводка по активному поголовью, здоровью, воспроизводству и операционным задачам. Данные стартовали из Excel и
            дополняются сотрудниками в реальном времени.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LiveRefresh intervalMs={20000} label="данные live" />
          {can(role, "MilkTest", "create") || can(role, "Movement", "create") || can(role, "Insemination", "create") || can(role, "MedicalRecord", "create") ? (
            <LinkButton href="/animals" variant="primary">+ Добавить событие</LinkButton>
          ) : null}
          {role === "DIRECTOR" && <LinkButton href="/audit" variant="secondary">Журнал аудита</LinkButton>}
          {role === "DIRECTOR" && <LinkButton href="/users" variant="secondary">Пользователи</LinkButton>}
        </div>
      </div>

      {/* Фокус роли */}
      <div className={`rounded-xl border px-4 py-3 ${role === "VET" ? "border-danger/25 bg-danger-soft" : role === "ZOOTECHNICIAN" ? "border-info/25 bg-info-soft" : role === "DIRECTOR" ? "border-brand-200 bg-brand-50" : "border-warning/25 bg-warning-soft"}`}>
        <p className="text-[13px] font-semibold text-ink">{focus.title}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{focus.text}</p>
      </div>

      {/* KPI: считается в src/lib/queries.ts getDashboardData. Активное поголовье =
          COUNT(Animal where inRegistry && status=ACTIVE); стельность = последнее УЗИ=PREGNANT / маточное поголовье;
          удой = среднее последней дойки за 120 дней. */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Активное поголовье" value={formatNumber(kpi.active)} unit="гол." hint={`Всего в модели ${formatNumber(kpi.total)} · реестр ${formatNumber(kpi.registry)}`} accent={role === "DIRECTOR"} />
        <Stat label="Стельность" value={formatPercent(kpi.pregnantShare)} hint={`${formatNumber(kpi.pregnant)} стельных из ${formatNumber(kpi.females)} маточного поголовья`} tone="green" />
        <Stat label="Средний удой" value={kpi.avgMilk === null ? "—" : formatKg(kpi.avgMilk, 1)} unit={kpi.avgMilk === null ? undefined : "кг/гол."} hint={`Последняя дойка · ${formatNumber(kpi.milkCows)} коров за 120 дней`} />
        <Stat
          label={role === "VET" ? "Просроченные обработки" : "План ветобработок"}
          value={formatNumber(kpi.overduePlan)}
          unit="просрочено"
          hint={`${formatNumber(kpi.soonPlan)} в ближайшие 30 дней · всего ${formatNumber(kpi.planTotal)}`}
          tone={kpi.overduePlan ? "red" : "green"}
          accent={role === "VET"}
        />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {showMedical && <Stat label="Лечение" value={formatNumber(data.health.treatment)} unit="гол." hint="Активный курс / ожидание молока" tone={data.health.treatment ? "amber" : "green"} />}
        <Stat label="Карантин" value={formatNumber(data.health.quarantine)} unit="гол." hint="Группа «Карантин»" tone={data.health.quarantine ? "red" : "green"} />
        <Stat label="Ожидание молока" value={formatNumber(data.health.withdrawal)} unit="гол." hint="Молоко пока не сдавать" tone={data.health.withdrawal ? "amber" : "green"} />
        <Stat label="Неполная история" value={formatNumber(kpi.incomplete)} unit="гол." hint="Нет ИНЖ / группы / событий 365 дн." tone={kpi.incomplete ? "amber" : "green"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Алерты */}
          <Card>
            <CardHeader title="Срочные задачи" subtitle="Автоматические уведомления, чтобы не забыть важное" action={<Badge tone={data.alerts.length ? "amber" : "green"}>{data.alerts.length}</Badge>} />
            <div className="grid gap-2.5 p-5 sm:grid-cols-2">
              {data.alerts.length ? data.alerts.map((alert) => <AlertCard key={alert.id} alert={alert} />) : <p className="text-[12px] text-muted">Активных тревог нет. Данные в порядке.</p>}
            </div>
          </Card>

          {canSee(role, "reproduction") && (
            <Card>
              <CardHeader title="Воспроизводство" subtitle="Результат последнего УЗИ по активным" action={<LinkButton href="/inseminations">Все осеменения</LinkButton>} />
              <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Стельных" value={formatNumber(kpi.pregnant)} tone="green" />
                <Stat label="Яловых" value={formatNumber(Math.max(0, kpi.checked - kpi.pregnant))} tone="red" />
                <Stat label="Без УЗИ" value={formatNumber(Math.max(0, kpi.females - kpi.checked))} />
                <Stat label="Дойных в группах" value={formatNumber(kpi.milking)} />
              </div>
            </Card>
          )}

          {canSee(role, "milk") && (
            <Card>
              <CardHeader title="Динамика удоя" subtitle="Средний надой по контрольным дойкам за 12 месяцев" />
              <div className="p-5"><MilkTrendChart points={data.trend} /></div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Стельность" subtitle="Последнее УЗИ" />
            <div className="p-5"><PregnancyDonut pregnant={kpi.pregnant} open={Math.max(0, kpi.checked - kpi.pregnant)} unknown={Math.max(0, kpi.females - kpi.checked)} total={kpi.females} /></div>
          </Card>

          <Card>
            <CardHeader title="Структура стада" subtitle={`${formatNumber(kpi.active)} активных · ${pluralWord(data.groups.length, ["группа", "группы", "групп"])}`} />
            <div className="p-5"><GroupBars groups={data.groups} /></div>
          </Card>

          {/* План ветобработок */}
          {canSee(role, "vetPlan") && (
            <Card>
              <CardHeader title="План ветмероприятий" subtitle="Последнее + нормативный интервал" action={<LinkButton href="/vet">Ветеринария</LinkButton>} />
              <ul className="divide-y divide-line/70">
                {data.planPreview.length ? data.planPreview.map((item) => (
                  <li key={`${item.animalId}-${item.type}`} className="px-5 py-3">
                    <Link href={`/animals/${item.inventoryNo}`} className="focus-ring block rounded-lg hover:bg-canvas/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] font-semibold text-ink">№ {item.inventoryNo} {item.name ?? ""}</span>
                          <span className="block truncate text-[11px] text-muted">{item.label}</span>
                        </span>
                        <Badge tone={item.days < 0 ? "red" : "green"}>{formatDate(item.due)}</Badge>
                      </div>
                    </Link>
                  </li>
                )) : <p className="px-5 py-4 text-[12px] text-muted">Нет просроченных или скорых мероприятий.</p>}
              </ul>
            </Card>
          )}

          {/* Неполная история */}
          <Card>
            <CardHeader title="Неполная история" subtitle="Нельзя принимать решение без проверки" action={<Badge tone={kpi.incomplete ? "amber" : "green"}>{kpi.incomplete}</Badge>} />
            <ul className="divide-y divide-line/70">
              {data.incompleteList.slice(0, 6).map((animal) => (
                <li key={animal.id}>
                  <Link href={`/animals/${animal.inventoryNo}`} className="focus-ring block px-5 py-2.5 hover:bg-canvas/60">
                    <span className="block truncate text-[12px] font-semibold text-ink">№ {animal.inventoryNo} {animal.name ?? ""}</span>
                    <span className="block truncate text-[11px] text-warning">{animal.issues.join(", ")}</span>
                  </Link>
                </li>
              ))}
              {!data.incompleteList.length && <li className="px-5 py-4 text-[12px] text-muted">Все активные животные имеют ИНЖ, группу и свежие события.</li>}
            </ul>
            <div className="border-t border-line/70 px-5 py-3"><Note>Критерий: нет ИНЖ, нет группы или последнее событие старше 365 дней.</Note></div>
          </Card>
        </div>
      </div>

      {/* Качество данных */}
      {canSee(role, "dataQuality") && (
        <Card>
          <CardHeader title="Целостность данных" subtitle="Результат импорта + ручные изменения не ломают связи" action={<LinkButton href="/quality">Подробнее</LinkButton>} />
          <div className="grid gap-4 p-5 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Проблемы импорта" value={formatNumber(data.issues.total)} />
            <Stat label="Дубли ИНЖ" value={formatNumber(data.issues.byCategory.DUPLICATE_INZH ?? 0)} tone="red" />
            <Stat label="Переисп. номера" value={formatNumber(data.issues.byCategory.REUSED_INVENTORY ?? 0)} tone="amber" />
            <Stat label="Вне реестра" value={formatNumber(data.issues.byCategory.ANIMAL_OUTSIDE_REGISTRY ?? 0)} tone="blue" />
            <Stat label="Без привязки" value={formatNumber((data.issues.byCategory.UNLINKED_MEDICAL ?? 0) + (data.issues.byCategory.UNLINKED_VET_EVENT ?? 0))} tone="amber" />
            <Stat label="История" value={`${formatNumber(kpi.active - kpi.incomplete)}/${formatNumber(kpi.active)}`} />
          </div>
        </Card>
      )}

      {/* Журнал аудита для руководителя */}
      {role === "DIRECTOR" && (
        <Card>
          <CardHeader
            title="Лента последних изменений"
            subtitle="Кто и что изменил. Отмена восстанавливает предыдущее значение и пишется в аудит."
            action={<LinkButton href="/audit">Открыть журнал аудита</LinkButton>}
          />
          <AuditFeed
            canRevert={role === "DIRECTOR"}
            items={recentAudit.map((row) => ({
            id: row.id, action: row.action, entity: row.entity, entityId: row.entityId, animalId: row.animalId,
            animalInventoryNo: row.animal?.inventoryNo ?? null, animalName: row.animal?.name ?? null,
            actorName: row.actorName, actorRole: row.actorRole, summary: row.summary, createdAt: row.createdAt, revertedAt: row.revertedAt,
          }))} />
        </Card>
      )}

      {!data.alerts.length && !data.incompleteList.length && !kpi.overduePlan ? <EmptyState title="Всё под контролем" description="Нет алертов, просрочек и неполных карточек." /> : null}
    </div>
  );
}
