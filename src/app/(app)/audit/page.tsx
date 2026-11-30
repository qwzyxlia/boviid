import Link from "next/link";
import { requireDirector } from "@/lib/auth/session";
import { getAuditFeed } from "@/lib/queries/audit";
import { Card, CardHeader, Badge, EmptyState } from "@/components/ui";
import { LiveRefresh } from "@/components/LiveRefresh";
import { revertAuditAction } from "@/lib/actions/audit";
import { ACTION_LABELS, ENTITY_LABELS, roleLabel, type Entity, type Role } from "@/lib/roles";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

/** Отменять можно только фактические изменения, а не вход/создание пользователя. */
const REVERTABLE = new Set(["CREATE", "UPDATE", "DELETE"]);

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  await requireDirector();
  const params = await searchParams;
  const data = await getAuditFeed({
    action: first(params.action),
    entity: first(params.entity),
    page: first(params.page),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Руководитель</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Журнал аудита</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Кто и что изменил. Снимки «до/после» хранятся в каждой записи, поэтому ошибочное действие
            сотрудника можно отменить, не теряя историю: отмена сама попадает в журнал.
          </p>
        </div>
        <LiveRefresh intervalMs={15000} label="лента live" />
      </div>

      <Card className="p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-[180px_180px_auto]">
          <select name="action" defaultValue={first(params.action)} className="input-base">
            <option value="">Любое действие</option>
            {Object.keys(data.actions).map((action) => (
              <option key={action} value={action}>
                {ACTION_LABELS[action] ?? action} ({data.actions[action]})
              </option>
            ))}
          </select>
          <select name="entity" defaultValue={first(params.entity)} className="input-base">
            <option value="">Любая сущность</option>
            {Object.keys(data.entities).map((entity) => (
              <option key={entity} value={entity}>
                {ENTITY_LABELS[entity as Entity] ?? entity} ({data.entities[entity]})
              </option>
            ))}
          </select>
          <button className="btn-primary h-11 px-4">Фильтр</button>
        </form>
      </Card>

      <Card>
        <CardHeader
          title="Лента изменений"
          subtitle={`${data.total} записей`}
          action={<Badge tone="blue">real-time</Badge>}
        />
        {data.items.length ? (
          <>
            <ul className="divide-y divide-line/70">
              {data.items.map((item) => (
                <li key={item.id} className="px-5 py-3 sm:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[12px] leading-relaxed text-ink">
                        <span className="font-semibold">{item.actorName}</span>{" "}
                        <span className="text-muted">{ACTION_LABELS[item.action] ?? item.action}</span>{" "}
                        <span className="font-medium">
                          {ENTITY_LABELS[item.entity as Entity] ?? item.entity}
                        </span>
                        {item.animalInventoryNo !== null && (
                          <>
                            {" "}корове{" "}
                            <Link
                              href={`/animals/${item.animalInventoryNo}${item.animalId ? `?animal=${item.animalId}` : ""}`}
                              className="font-mono font-semibold text-brand-700 hover:underline"
                            >
                              № {item.animalInventoryNo}
                            </Link>
                          </>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">{item.summary}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone="gray">{roleLabel((item.actorRole as Role) ?? "OPERATOR")}</Badge>
                        <span className="text-[10px] text-muted">{formatDate(item.createdAt)}</span>
                        {item.revertedAt && <Badge tone="amber">отменено</Badge>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {REVERTABLE.has(item.action) &&
                        !item.revertedAt &&
                        item.entityId &&
                        item.entity !== "User" && (
                          <form action={revertAuditAction}>
                            <input type="hidden" name="id" value={item.id} />
                            <input type="hidden" name="back" value="/audit" />
                            <button className="btn-secondary h-8 px-3 text-[11px] text-danger">
                              Отменить запись
                            </button>
                          </form>
                        )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {data.totalPages > 1 && (
              <nav className="flex flex-wrap items-center gap-1.5 border-t border-line/70 p-4">
                {Array.from({ length: data.totalPages }, (_, i) => i + 1)
                  .filter(
                    (page) =>
                      page === 1 ||
                      page === data.totalPages ||
                      Math.abs(page - data.page) <= 1,
                  )
                  .map((page) => (
                    <Link
                      key={page}
                      href={`/audit?page=${page}${first(params.action) ? `&action=${first(params.action)}` : ""}${
                        first(params.entity) ? `&entity=${first(params.entity)}` : ""
                      }`}
                      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-[12px] font-semibold ${
                        page === data.page
                          ? "border-brand-700 bg-brand-700 text-white"
                          : "border-line bg-white text-muted hover:text-ink"
                      }`}
                    >
                      {page}
                    </Link>
                  ))}
              </nav>
            )}
          </>
        ) : (
          <EmptyState
            title="Нет записей"
            description="Изменения сотрудников появятся здесь. Лента обновляется автоматически."
          />
        )}
      </Card>
    </div>
  );
}
