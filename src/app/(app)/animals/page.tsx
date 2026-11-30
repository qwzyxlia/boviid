import Link from "next/link";
import { getRegistryData, type RegistryQuery } from "@/lib/queries";
import { formatAge, formatDate, formatNumber, plural, pluralWord } from "@/lib/format";
import { STATUS_LABELS, type AnimalStatus } from "@/lib/domain";
import { Badge, Card, EmptyState, LinkButton, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** Собирает ссылку, сохраняя все активные фильтры. */
function withQuery(query: RegistryQuery, patch: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...patch })) {
    if (value !== undefined && value !== "" && !(key === "page" && value === "1")) {
      params.set(key, value);
    }
  }
  const suffix = params.toString();
  return suffix ? `/animals?${suffix}` : "/animals";
}

function SortLink({
  label,
  field,
  query,
  align = "left",
}: {
  label: string;
  field: string;
  query: RegistryQuery;
  align?: "left" | "right";
}) {
  const active = (query.sort ?? "inventoryNo") === field;
  const nextDir = active && (query.dir ?? "asc") === "asc" ? "desc" : "asc";
  return (
    <Link
      href={withQuery(query, { sort: field, dir: nextDir, page: undefined })}
      className={`inline-flex items-center gap-1 hover:text-ink ${align === "right" ? "justify-end" : ""} ${
        active ? "text-brand-700" : ""
      }`}
    >
      {label}
      <span className={`text-[9px] ${active ? "opacity-100" : "opacity-30"}`}>
        {active && (query.dir ?? "asc") === "desc" ? "▼" : "▲"}
      </span>
    </Link>
  );
}

const PROBLEMS = [
  { id: "", label: "Все" },
  { id: "no-inzh", label: "Без ИНЖ" },
  { id: "no-group", label: "Без группы" },
  { id: "restored", label: "Вне реестра" },
  { id: "reused", label: "Переиспользованный №" },
];

export default async function AnimalsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query: RegistryQuery = {
    q: first(params.q),
    status: first(params.status),
    group: first(params.group),
    breed: first(params.breed),
    scope: first(params.scope),
    problem: first(params.problem),
    sort: first(params.sort),
    dir: first(params.dir),
    page: first(params.page),
  };

  const data = await getRegistryData(query);
  const { options } = data;
  const pageNumbers = Array.from({ length: data.totalPages }, (_, index) => index + 1).filter(
    (page) =>
      page === 1 ||
      page === data.totalPages ||
      Math.abs(page - data.page) <= 1,
  );

  const activeProblems = PROBLEMS.filter((item) => item.id === query.problem);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Единый реестр</p>
          <h1 className="mt-1.5 text-[30px] font-bold leading-tight tracking-[-0.035em] text-ink sm:text-[34px]">
            Животные
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            {formatNumber(options.totals.registry)} записей реестра · {formatNumber(options.totals.restored)} карточек
            восстановлено из событий · {formatNumber(options.totals.reused)}{" "}
            {pluralWord(options.totals.reused, ["номер", "номера", "номеров"])} с переиспользованным инвентарным
            номером.
          </p>
        </div>
      </div>

      {/* Быстрые фильтры по проблемам данных */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PROBLEMS.map((item) => {
          const active = query.problem === item.id || (!query.problem && !item.id);
          return (
            <Link
              key={item.id || "all"}
              href={withQuery(query, { problem: item.id || undefined, page: undefined })}
              className={`focus-ring rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                active
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-line bg-white text-muted hover:border-brand-300 hover:text-ink"
              }`}
            >
              {item.label}
              {item.id === "restored" && (
                <span className="ml-1.5 opacity-70">{formatNumber(options.totals.restored)}</span>
              )}
              {item.id === "reused" && (
                <span className="ml-1.5 opacity-70">{formatNumber(options.totals.reused)}</span>
              )}
              {item.id === "no-inzh" && (
                <span className="ml-1.5 opacity-70">{formatNumber(options.totals.noInzh)}</span>
              )}
            </Link>
          );
        })}
        {query.scope === "all" && <Badge tone="blue">включая карточки вне реестра</Badge>}
      </div>

      <Card>
        {/* Панель фильтров: обычная GET-форма, работает без JS. */}
        <form method="get" className="border-b border-line/70 p-4 sm:p-5">
          {query.scope === "all" && <input type="hidden" name="scope" value="all" />}
          {query.problem && <input type="hidden" name="problem" value={query.problem} />}
          <div className="grid gap-2.5 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_auto]">
            <label className="relative block">
              <span className="sr-only">Поиск по номеру, ИНЖ или кличке</span>
              <svg
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                fill="none"
                aria-hidden="true"
              >
                <path d="m21 21-4.35-4.35M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                name="q"
                defaultValue={query.q}
                placeholder="№, ИНЖ или кличка — например 1027 или KZT136"
                className="input-base pl-10"
              />
            </label>

            <label>
              <span className="sr-only">Статус</span>
              <select name="status" defaultValue={query.status} className="input-base">
                <option value="">Все статусы</option>
                {options.statuses.map((status) => (
                  <option key={status.status} value={status.status}>
                    {status.label} ({status.count})
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="sr-only">Группа</span>
              <select name="group" defaultValue={query.group} className="input-base">
                <option value="">Все группы</option>
                {options.groups.filter((group) => group.count > 0).map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} ({group.count})
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="sr-only">Порода</span>
              <select name="breed" defaultValue={query.breed} className="input-base">
                <option value="">Все породы</option>
                {options.breeds.map((breed) => (
                  <option key={breed.id} value={breed.id}>
                    {breed.name} ({breed.count})
                  </option>
                ))}
              </select>
            </label>

            <div className="flex gap-2">
              <button
                type="submit"
                className="focus-ring h-11 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
              >
                Найти
              </button>
              {(query.q || query.status || query.group || query.breed || query.problem) && (
                <Link
                  href="/animals"
                  className="focus-ring flex h-11 items-center rounded-xl border border-line px-3 text-xs font-semibold text-muted hover:text-ink"
                >
                  Сбросить
                </Link>
              )}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
            <span>
              Найдено: <span className="font-semibold text-ink">{formatNumber(data.total)}</span>
            </span>
            <span>
              Активных: <span className="font-semibold text-ink">{formatNumber(options.totals.active)}</span>
            </span>
            <Link
              href={withQuery(query, { scope: query.scope === "all" ? undefined : "all", page: undefined })}
              className="hover:text-ink underline decoration-dotted underline-offset-2"
            >
              {query.scope === "all" ? "Только реестр" : "Показать карточки вне реестра"}
            </Link>
            {activeProblems.length > 0 && activeProblems[0].id && (
              <Badge tone="amber">фильтр: {activeProblems[0].label}</Badge>
            )}
          </div>
        </form>

        {data.animals.length ? (
          <>
            <div className="table-scroll overflow-x-auto">
              <table className="table-base min-w-[880px]">
                <thead>
                  <tr>
                    <th className="w-[92px]">
                      <SortLink label="№" field="inventoryNo" query={query} />
                    </th>
                    <th>
                      <SortLink label="Животное" field="name" query={query} />
                    </th>
                    <th>Группа</th>
                    <th>Порода</th>
                    <th>
                      <SortLink label="Рождение" field="birthDate" query={query} />
                    </th>
                    <th>
                      <SortLink label="ИНЖ" field="inzh" query={query} />
                    </th>
                    <th>
                      <SortLink label="Статус" field="status" query={query} />
                    </th>
                    <th className="w-[80px]" />
                  </tr>
                </thead>
                <tbody>
                  {data.animals.map((animal) => (
                    <tr key={animal.id}>
                      <td className="font-mono text-[13px] font-semibold text-ink">
                        <Link href={`/animals/${animal.inventoryNo}?animal=${animal.id}`} className="hover:text-brand-700">
                          {animal.inventoryNo}
                        </Link>
                      </td>
                      <td>
                        <Link href={`/animals/${animal.inventoryNo}?animal=${animal.id}`} className="group block">
                          <span className="flex items-center gap-1.5 font-medium text-ink group-hover:text-brand-700">
                            {animal.name ?? <span className="text-muted">Без клички</span>}
                            {!animal.inRegistry && (
                              <span className="rounded bg-[#FBF3E2] px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-warning">
                                вне реестра
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-muted">
                            {animal.sex === "FEMALE" ? "корова / тёлка" : animal.sex === "MALE" ? "бык / бычок" : ""}
                          </span>
                        </Link>
                      </td>
                      <td>
                        {animal.group ? (
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-ink">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
                            {animal.group.name}
                          </span>
                        ) : (
                          <span className="text-[12px] text-warning">не указана</span>
                        )}
                      </td>
                      <td className="text-[12px] text-muted">{animal.breed?.name ?? "—"}</td>
                      <td className="whitespace-nowrap text-[12px]">
                        <span className="block text-ink">{formatDate(animal.birthDate)}</span>
                        <span className="text-[11px] text-muted">
                          {floatAge(animal.birthDate)}
                        </span>
                      </td>
                      <td className="font-mono text-[11px]">
                        {animal.inzh ? (
                          <span className="text-ink">{animal.inzh}</span>
                        ) : (
                          <span className="text-warning">не указан</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={animal.status} label={STATUS_LABELS[animal.status as AnimalStatus] ?? animal.status} />
                        {animal.disposal && (
                          <span className="mt-1 block text-[10px] text-muted">
                            {formatDate(animal.disposal.date)}
                          </span>
                        )}
                      </td>
                      <td className="text-right">
                        <Link
                          href={`/animals/${animal.inventoryNo}?animal=${animal.id}`}
                          className="focus-ring inline-flex h-8 items-center rounded-lg border border-line px-2.5 text-[11px] font-semibold text-ink hover:border-brand-300 hover:text-brand-700"
                        >
                          Паспорт
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-line/70 px-4 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p>
                Стр. {data.page} из {plural(data.totalPages, ["страницы", "страниц", "страниц"])} · показано{" "}
                {data.animals.length} из {formatNumber(data.total)}
              </p>
              <div className="flex items-center gap-1">
                {data.page > 1 && (
                  <Link
                    href={withQuery(query, { page: String(data.page - 1) })}
                    className="focus-ring rounded-lg border border-line px-2.5 py-1.5 font-medium text-ink hover:bg-canvas"
                  >
                    ← Назад
                  </Link>
                )}
                {pageNumbers.map((page, index) => {
                  const previous = pageNumbers[index - 1];
                  return (
                    <span key={page} className="flex items-center gap-1">
                      {previous && page - previous > 1 && <span className="px-1 text-muted/60">…</span>}
                      <Link
                        href={withQuery(query, { page: String(page) })}
                        className={`focus-ring rounded-lg px-2.5 py-1.5 font-medium ${
                          page === data.page
                            ? "bg-brand-700 text-white"
                            : "border border-line text-ink hover:bg-canvas"
                        }`}
                      >
                        {page}
                      </Link>
                    </span>
                  );
                })}
                {data.page < data.totalPages && (
                  <Link
                    href={withQuery(query, { page: String(data.page + 1) })}
                    className="focus-ring rounded-lg border border-line px-2.5 py-1.5 font-medium text-ink hover:bg-canvas"
                  >
                    Вперёд →
                  </Link>
                )}
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title="Ничего не найдено"
            description="Измените запрос или сбросьте фильтры. Поиск понимает инвентарный номер, ИНЖ и кличку."
            action={<LinkButton href="/animals">Сбросить фильтры</LinkButton>}
          />
        )}
      </Card>

      <p className="text-[11px] leading-relaxed text-muted">
        Поиск по ИНЖ устойчив к форматам: <span className="code">KZT136722239</span>,{" "}
        <span className="code">T136722239</span> и <span className="code">KZ T1 36722239</span> дают одну карточку.
        Если инвентарный номер переиспользован, в паспорте появится выбор особи с датами рождения.
      </p>
    </div>
  );
}

function floatAge(birthDate: Date | null): string {
  if (!birthDate) return "дата неизвестна";
  return formatAge(birthDate, new Date(Date.UTC(2026, 10, 30)));
}
