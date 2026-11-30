import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getPassportsData } from "@/lib/queries/workspaces";
import { Badge, Card, EmptyState, StatusBadge } from "@/components/ui";
import { PREGNANCY_LABELS } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { HEALTH_STATUS_LABELS, HEALTH_STATUS_TONES, type AnimalStatus, STATUS_LABELS } from "@/lib/domain";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }

export default async function PassportsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser();
  const params = await searchParams;
  const data = await getPassportsData({
    q: first(params.q), group: first(params.group), health: first(params.health), page: first(params.page),
  });

  const pageNumbers = Array.from({ length: data.totalPages }, (_, i) => i + 1).filter((p) => p === 1 || p === data.totalPages || Math.abs(p - data.page) <= 1);

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Цифровые паспорта</p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Карточки животных</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Быстрый вход в интерактивный паспорт. Поиск по № или ИНЖ. Активное поголовье.</p>
      </div>

      <Card className="p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-[1fr_180px_160px_auto]">
          <input name="q" defaultValue={first(params.q)} placeholder="№ инвентарный или ИНЖ" className="input-base" />
          <select name="group" defaultValue={first(params.group)} className="input-base">
            <option value="">Все группы</option>
            {data.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
          <select name="health" defaultValue={first(params.health)} className="input-base">
            <option value="">Любое здоровье</option>
            {Object.entries(HEALTH_STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <button className="btn-primary h-11 px-4">Найти</button>
        </form>
      </Card>

      {data.animals.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.animals.map((animal) => (
            <Link key={animal.id} href={`/animals/${animal.inventoryNo}?animal=${animal.id}`} className="focus-ring card block p-4 transition-shadow hover:shadow-pop">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[12px] font-semibold text-brand-700">№ {animal.inventoryNo}</p>
                  <p className="mt-0.5 truncate text-[15px] font-bold text-ink">{animal.name ?? "Без клички"}</p>
                </div>
                <Badge tone={(HEALTH_STATUS_TONES[animal.healthStatus] ?? "green") as "green" | "red" | "amber" | "gray"}>{animal.healthLabel}</Badge>
              </div>
              <p className="mt-1 truncate text-[11px] text-muted">{animal.group?.name ?? "без группы"} · {animal.breed?.name ?? "порода ?"}</p>
              <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5 text-[11px]">
                <span className="font-mono text-muted">{animal.inzh ?? "нет ИНЖ"}</span>
                <span className="text-muted">{formatDate(animal.birthDate)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <StatusBadge status={animal.status} label={animal.statusLabel ?? STATUS_LABELS[animal.status as AnimalStatus] ?? animal.status} />
                <span className="font-medium text-ink">{PREGNANCY_LABELS[animal.pregnancy] ?? "УЗИ ?"}{animal.lastMilk !== null ? ` · ${animal.lastMilk} кг` : ""}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : <Card><EmptyState title="Никого не найдено" description="Смягчите фильтры." /></Card>}

      {data.totalPages > 1 && (
        <nav className="flex flex-wrap items-center gap-1.5">
          {pageNumbers.map((page) => {
            const params2 = new URLSearchParams(); params2.set("page", String(page));
            if (first(params.q)) params2.set("q", first(params.q));
            if (first(params.group)) params2.set("group", first(params.group));
            if (first(params.health)) params2.set("health", first(params.health));
            return <Link key={page} href={`/passports?${params2.toString()}`} className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-[12px] font-semibold ${page === data.page ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-muted hover:text-ink"}`}>{page}</Link>;
          })}
        </nav>
      )}
    </div>
  );
}
