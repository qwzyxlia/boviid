import Link from "next/link";
import { getQualityData } from "@/lib/queries";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatNumber } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, LinkButton, Note, Stat, type Tone } from "@/components/ui";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const CATEGORY_META: Record<string, { label: string; description: string; tone: Tone }> = {
  ANIMAL_OUTSIDE_REGISTRY: {
    label: "Животные вне реестра",
    description: "Особь встречается в отёлах, перемещениях или выбытии, но карточки в реестре нет. Создана восстановленная карточка, чтобы не потерять историю.",
    tone: "blue",
  },
  UNLINKED_MEDICAL: {
    label: "Ветзаписи без привязки",
    description: "В ветжурнале вместо номера указана кличка, которая встречается у нескольких животных. Запись сохранена, но требует ручной сверки.",
    tone: "amber",
  },
  REUSED_INVENTORY: {
    label: "Переиспользованные инвентарные номера",
    description: "Один номер принадлежит разным особям — старой корове и родившемуся позже телёнку. События разнесены по датам рождения и выбытия.",
    tone: "amber",
  },
  UNLINKED_VET_EVENT: {
    label: "Ветмероприятия без привязки",
    description: "ИНЖ в журнале обработок не найден в реестре даже по последним 9 цифрам. Запись осталась в системе с пустой ссылкой.",
    tone: "amber",
  },
  DUPLICATE_INZH: {
    label: "Дубли ИНЖ",
    description: "Один и тот же ИНЖ присвоен нескольким животным. Обычно это двойной ввод карточки или ошибка биркования — нужна физическая сверка.",
    tone: "red",
  },
  MISSING_INZH: {
    label: "Животные без ИНЖ",
    description: "Сверить с ветмероприятиями невозможно. В пилоте — обязательное поле при приёмке животного.",
    tone: "amber",
  },
  EVENT_OUTSIDE_LIFESPAN: {
    label: "События вне периода жизни",
    description: "Событие датировано раньше рождения или позже выбытия выбранной особи. Признак ошибки в номере или дате.",
    tone: "red",
  },
  CALVING_WITHOUT_MOTHER: {
    label: "Отёлы без матери",
    description: "В журнале отёлов указан номер коровы, которой нет в модели.",
    tone: "red",
  },
  MISSING_GROUP: {
    label: "Без производственной группы",
    description: "Активное животное не отнесено к группе — невозможно посчитать структуру стада и рацион.",
    tone: "gray",
  },
};

const SEVERITY_LABELS: Record<string, { label: string; tone: Tone }> = {
  ERROR: { label: "Ошибка", tone: "red" },
  WARNING: { label: "Предупреждение", tone: "amber" },
  INFO: { label: "Информация", tone: "blue" },
};

export default async function QualityPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : "";
  const user = await requireRole(["DIRECTOR", "VET", "ZOOTECHNICIAN"], "качество данных");
  const data = await getQualityData(category || undefined);
  const role = user.role;
  const stats = data.stats as
    | {
        events?: Record<string, number>;
        outsideLifespan?: Record<string, number>;
        reusedInventoryCount?: number;
        registryAnimals?: number;
        animalsOutsideRegistry?: number;
      }
    | null;

  const categories = Object.entries(data.byCategory).sort((a, b) => b[1] - a[1]);
  const errors = data.bySeverity.ERROR ?? 0;
  const warnings = data.bySeverity.WARNING ?? 0;
  const info = data.bySeverity.INFO ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Прозрачность импорта</p>
          <h1 className="mt-1.5 text-[30px] font-bold leading-tight tracking-[-0.035em] text-ink sm:text-[34px]">
            Качество данных
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
            Мы не «причесали» Excel молча: каждая неоднозначность записана в журнал. Это одновременно отчёт о
            качестве исходных данных и чек-лист для пилота.
          </p>
        </div>
        <Badge tone={role === "VET" ? "blue" : "green"}>
          {role === "VET" ? "ветврач видит медзаписи" : "журнал доступен"}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Всего записей"
          value={formatNumber(data.total)}
          hint="журнал проблем импорта"
        />
        <Stat
          label="Ошибки"
          value={formatNumber(errors)}
          hint="требуют ручной сверки"
          tone={errors ? "red" : "green"}
        />
        <Stat
          label="Предупреждения"
          value={formatNumber(warnings)}
          hint="сохранены, но помечены"
          tone={warnings ? "amber" : "green"}
        />
        <Stat
          label="Восстановлено карточек"
          value={formatNumber(info)}
          hint="животные вне реестра"
          tone="blue"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader
              title="Распределение проблем"
              subtitle={category ? `Фильтр: ${CATEGORY_META[category]?.label ?? category}` : "Нажмите на категорию, чтобы отфильтровать журнал"}
              action={
                category ? (
                  <LinkButton href="/quality">Сбросить</LinkButton>
                ) : undefined
              }
            />
            <ul className="divide-y divide-line/70">
              {categories.map(([key, count]) => {
                const meta = CATEGORY_META[key] ?? {
                  label: key,
                  description: "Прочая проблема импорта.",
                  tone: "gray" as Tone,
                };
                const active = category === key;
                return (
                  <li key={key}>
                    <Link
                      href={active ? "/quality" : `/quality?category=${key}`}
                      className={`focus-ring flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-canvas/60 sm:px-6 ${
                        active ? "bg-brand-50/50" : ""
                      }`}
                    >
                      <Badge tone={meta.tone}>{formatNumber(count)}</Badge>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-ink">{meta.label}</span>
                        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{meta.description}</span>
                      </span>
                      <span className="mt-0.5 text-[11px] text-muted">{active ? "фильтр" : "→"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader
              title="Журнал"
              subtitle={`${formatNumber(data.filteredTotal)} записей${category ? " в выбранной категории" : ""} · показаны последние 80`}
            />
            {data.issues.length ? (
              <div className="table-scroll overflow-x-auto">
                <table className="table-base min-w-[720px]">
                  <thead>
                    <tr>
                      <th className="w-[110px]">Важность</th>
                      <th className="w-[170px]">Категория</th>
                      <th>Описание</th>
                      <th className="w-[120px]">Объект</th>
                      <th className="w-[90px]">Ссылка</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.issues.map((issue) => {
                      const severity = SEVERITY_LABELS[issue.severity] ?? { label: issue.severity, tone: "gray" as Tone };
                      return (
                        <tr key={issue.id}>
                          <td>
                            <Badge tone={severity.tone} dot>{severity.label}</Badge>
                          </td>
                          <td className="text-[11px] text-muted">
                            {CATEGORY_META[issue.category]?.label ?? issue.category}
                          </td>
                          <td className="max-w-[420px] text-[12px] leading-relaxed text-ink">{issue.message}</td>
                          <td className="text-[11px] text-muted">
                            {issue.entity}
                            {issue.recordRef ? ` · ${issue.recordRef}` : ""}
                          </td>
                          <td>
                            {issue.animal ? (
                              <Link
                                href={`/animals/${issue.animal.inventoryNo}?animal=${issue.animal.id}`}
                                className="text-[11px] font-semibold text-brand-700 hover:underline"
                              >
                                № {issue.animal.inventoryNo}
                              </Link>
                            ) : (
                              <span className="text-[11px] text-muted/60">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="Записей нет" description="Для выбранной категории проблем не найдено." />
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Импорт" subtitle="Последний прогон скрипта" />
            {data.importRun ? (
              <div className="space-y-2.5 p-5 text-[12px] sm:p-6">
                <Row label="Файл" value={data.importRun.sourceFile} />
                <Row label="Старт" value={formatDate(data.importRun.startedAt)} />
                <Row label="Завершён" value={formatDate(data.importRun.finishedAt)} />
                <Row label="Строк прочитано" value={formatNumber(data.importRun.rowsRead)} />
                <Row label="Животных" value={formatNumber(data.importRun.animals)} />
                <Row label="Событий" value={formatNumber(data.importRun.events)} />
                <Row label="Проблем" value={formatNumber(data.importRun.issues)} />
                {stats?.events && (
                  <div className="!mt-4 rounded-xl bg-canvas/70 p-3.5">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                      События по типам
                    </p>
                    <ul className="space-y-1 text-[11px]">
                      {Object.entries(stats.events).map(([key, value]) => (
                        <li key={key} className="flex justify-between gap-2">
                          <span className="text-muted">{EVENT_LABELS[key] ?? key}</span>
                          <span className="font-semibold text-ink">{formatNumber(value)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState title="Импорт не найден" description="Запустите npm run import." />
            )}
          </Card>

          <Card>
            <CardHeader title="Решения по «грязным» данным" />
            <div className="space-y-4 p-5 text-[11px] leading-relaxed text-muted sm:p-6">
              <Method
                title="Даты"
                text="Excel отдаёт даты со временем 18:59 UTC — артефакт часового пояса. Сдвигаем на +6 часов и берём календарный день. Строки dd.mm.yy и dd/mm/yyyy разбираем вручную, иначе 05.09 читается как 9 мая."
              />
              <Method
                title="Инвентарные номера"
                text="Номер не уникален: 68 номеров используются повторно. Событие привязывается к особи, которая уже родилась и ещё не выбыла на дату события; из подходящих выбирается самая молодая."
              />
              <Method
                title="ИНЖ"
                text="Формат KZT…, T…, KZ T1 … нормализуем и храним последние 9 цифр. Это дало 4 391 дополнительную привязку ветмероприятий; без нормализации они бы потерялись."
              />
              <Method
                title="Клички в ветжурнале"
                text="221 запись содержит номер вместе с кличкой — номер извлекается. 94 записи только с кличкой: привязываем, если кличка уникальна среди живых на эту дату; иначе помечаем AMBIGUOUS."
              />
              <Method
                title="Прогноз ветобработок"
                text="В данных нет будущих дат, поэтому план = последняя обработка + нормативный интервал (ящур — 182 дня, остальные — 365). В пилоте интервалы придут из регламента хозяйства."
              />
            </div>
          </Card>

          <Note>
            Журнал не удаляет записи: каждая проблема видна и кликабельна. Это осознанный выбор — для пилота важнее
            доверие к данным, чем «идеальная» витрина.
          </Note>
        </div>
      </div>
    </div>
  );
}

const EVENT_LABELS: Record<string, string> = {
  inseminations: "Осеменения",
  calvings: "Отёлы",
  milk: "Контрольные дойки",
  medical: "Ветжурнал",
  vetEvents: "Ветмероприятия",
  movements: "Перемещения",
  disposals: "Выбытие",
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="max-w-[60%] truncate text-right font-medium text-ink">{value}</span>
    </div>
  );
}

function Method({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold text-ink">{title}</p>
      <p>{text}</p>
    </div>
  );
}
