import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getPassport, type PassportFull } from "@/lib/queries";
import { getEditableEvent, type EditableEvent } from "@/lib/queries/edit";
import { getFormOptions } from "@/lib/options";
import { prisma } from "@/lib/prisma";
import { inzhDigits } from "@/lib/domain";
import { requireUser } from "@/lib/auth/session";
import { can, canSee, canCreateAnyEvent, type Entity } from "@/lib/roles";
import { isFocus } from "@/lib/roles";
import {
  CALVING_COURSE_LABELS,
  DIAGNOSIS_CATEGORY_LABELS,
  DISPOSAL_KIND_LABELS,
  HEALTH_STATUS_LABELS,
  HEALTH_STATUS_TONES,
  PREGNANCY_LABELS,
  SEX_LABELS,
  STATUS_LABELS,
  VET_TYPE_LABELS,
  type AnimalStatus,
  type VetType,
} from "@/lib/domain";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Fact,
  LinkButton,
  Note,
  StatusBadge,
  type Tone,
} from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { MilkHistoryChart } from "@/components/passport-charts";
import { EventForm } from "@/components/EventForm";
import { PassportTimeline, type PassportTimelineItem } from "@/components/PassportTimeline";
import { LiveRefresh } from "@/components/LiveRefresh";
import { formatAge, formatDate, formatDateLong, formatKg, formatNumber, formatPercent, plural } from "@/lib/format";

export const dynamic = "force-dynamic";

type Params = Promise<{ inventoryNo: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function PassportPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { inventoryNo: raw } = await params;
  const query = await searchParams;
  let inventoryNo = Number(raw);

  // Паспорт можно открыть и по ИНЖ: /animals/KZT136722239. Ищем по нормализованному
  // ИНЖ или последним 9 цифрам и переходим на канонический URL с инвентарным №.
  if (!Number.isFinite(inventoryNo)) {
    const digits = inzhDigits(raw);
    const found = await prisma.animal.findFirst({
      where: { OR: [{ inzh: raw.toUpperCase() }, ...(digits ? [{ inzhDigits: digits }] : [])] },
      orderBy: { id: "asc" },
      select: { id: true, inventoryNo: true },
    });
    if (!found) notFound();
    redirect(`/animals/${found.inventoryNo}?animal=${found.id}`);
  }
  if (!Number.isFinite(inventoryNo)) notFound();

  const animalId = Number(first(query.animal)) || undefined;
  const user = await requireUser();
  const role = user.role;

  const [data, formOptions] = await Promise.all([
    getPassport(inventoryNo, animalId),
    getFormOptions(role === "VET" ? user.assignedGroupId : null),
  ]);
  if (!data) notFound();

  if (data.kind === "candidates") {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <p className="eyebrow">Инвентарный № {inventoryNo}</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Под этим номером несколько животных</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Инвентарные номера переиспользуются после выбытия. Выберите нужную особь по дате рождения, ИНЖ или группе.
          </p>
        </div>
        <Card>
          <ul className="divide-y divide-line/70">
            {data.candidates.map((candidate) => (
              <li key={candidate.id}>
                <Link href={`/animals/${inventoryNo}?animal=${candidate.id}`} className="focus-ring flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas/60">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 font-mono text-sm font-bold text-brand-800">{inventoryNo}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{candidate.name ?? "Без клички"}</span>
                    <span className="block text-[11px] text-muted">род. {formatDate(candidate.birthDate)} · {candidate.groupName ?? "без группы"} · ИНЖ {candidate.inzh ?? "не указан"}</span>
                  </span>
                  <StatusBadge status={candidate.status} label={STATUS_LABELS[candidate.status as AnimalStatus] ?? candidate.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <LinkButton href="/animals">← Вернуться в реестр</LinkButton>
      </div>
    );
  }

  // --- Режим редактирования события ---------------------------------------
  const editParam = first(query.edit);
  const [editEntityRaw, editIdRaw] = editParam.split("-");
  let editing: EditableEvent | null = null;
  if (editParam && editIdRaw) {
    const id = Number(editIdRaw);
    if (Number.isFinite(id) && can(role, editEntityRaw as Entity, "update")) {
      editing = await getEditableEvent(editEntityRaw, id);
    }
  }
  const newParam = first(query.new);
  const showComposer = canCreateAnyEvent(role);
  const composerAnchor = `/animals/${data.animal.inventoryNo}?animal=${data.animal.id}`;

  return <PassportView data={data} role={role} formOptions={formOptions} editing={editing} showComposer={showComposer} defaultNew={newParam} composerAnchor={composerAnchor} />;
}

function SectionCard({ title, subtitle, action, focused, children }: { title: string; subtitle?: string; action?: React.ReactNode; focused?: boolean; children: React.ReactNode }) {
  return (
    <Card className={focused ? "ring-1 ring-brand-200" : ""}>
      <CardHeader title={title} subtitle={subtitle} action={action} />
      {children}
    </Card>
  );
}

function PassportView({
  data,
  role,
  formOptions,
  editing,
  showComposer,
  defaultNew,
  composerAnchor,
}: {
  data: PassportFull;
  role: string;
  formOptions: Awaited<ReturnType<typeof getFormOptions>>;
  editing: EditableEvent | null;
  showComposer: boolean;
  defaultNew: string;
  composerAnchor: string;
}) {
  const { animal } = data;
  const r = role as Parameters<typeof canSee>[0];
  const statusLabel = STATUS_LABELS[animal.status as AnimalStatus] ?? animal.status;
  const pregnancy = data.lastInsemination ? PREGNANCY_LABELS[data.lastInsemination.result] ?? "—" : "нет данных";
  const pregnancyTone: Tone = data.lastInsemination?.result === "PREGNANT" ? "green" : data.lastInsemination?.result === "OPEN" ? "red" : "gray";
  const showDrugDetails = canSee(r, "drugDetails");
  const showMedical = canSee(r, "medical");
  const healthTone = (HEALTH_STATUS_TONES[animal.healthStatus] ?? "green") as Tone;

  const timelineItems: PassportTimelineItem[] = data.timeline.map((item) => ({
    key: item.key, date: item.date, kind: item.kind, title: item.title, detail: item.detail, badge: item.badge, tone: item.tone, related: item.related, entity: item.entity, entityId: item.entityId, author: item.author, source: item.source,
  }));

  const options = { groups: formOptions.groups, bulls: formOptions.bulls, diagnoses: formOptions.diagnoses, drugs: formOptions.drugs, vets: formOptions.vets };

  return (
    <div className="space-y-5">
      {/* Хлебные крошки */}
      <nav className="flex items-center gap-1.5 text-[11px] text-muted" aria-label="Хлебные крошки">
        <Link href="/animals" className="hover:text-ink">Реестр</Link>
        <span className="text-muted/50">/</span>
        <span className="text-ink">№ {animal.inventoryNo}</span>
      </nav>

      {/* Шапка паспорта */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand-700 text-white">
              <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-lime">инв. №</span>
              <span className="font-mono text-xl font-bold leading-tight tracking-[-0.02em]">{animal.inventoryNo}</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink sm:text-[30px]">{animal.name ?? "Без клички"}</h1>
                <StatusBadge status={animal.status} label={statusLabel} />
                <Badge tone={healthTone} dot>{HEALTH_STATUS_LABELS[animal.healthStatus] ?? animal.healthStatus}</Badge>
                {data.lastInsemination?.result === "PREGNANT" && <Badge tone="green">Стельная</Badge>}
                {!animal.inRegistry && <Badge tone="amber">восстановлена из событий</Badge>}
                {data.siblings.length > 1 && <Badge tone="blue">№ переиспользован</Badge>}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
                <span>ИНЖ <span className="font-mono text-ink">{animal.inzh ?? "не указан"}</span></span>
                <span>{SEX_LABELS[(animal.sex as keyof typeof SEX_LABELS) ?? "UNKNOWN"]}</span>
                <span>{animal.breed?.name ?? "порода не указана"}</span>
                <span>{animal.group?.name ?? "без группы"}</span>
                <span>род. {formatDate(animal.birthDate)} · {formatAge(animal.birthDate, data.ageAt)}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <LiveRefresh intervalMs={25000} label="паспорт live" />
            {showComposer && (
              <Link href={`${composerAnchor}&new=1#event-editor`} className="btn-primary h-11 px-4">+ Добавить событие</Link>
            )}
            <PrintButton />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line/70 bg-canvas/40 px-5 py-5 sm:grid-cols-3 sm:px-6 lg:grid-cols-6">
          <Fact label="Стельность" value={pregnancy} hint={data.lastInsemination ? `осеменение ${formatDate(data.lastInsemination.date)}` : "осеменений не было"} tone={pregnancyTone} />
          <Fact label="Последний отёл" value={data.lastCalving ? formatDate(data.lastCalving.date) : "—"} hint={data.daysInMilk !== null ? `${data.daysInMilk} дн. в лактации` : "нет отёлов"} />
          <Fact label="Последний удой" value={data.latestMilk?.milkKg ? formatKg(data.latestMilk.milkKg, 1) : "—"} hint={data.latestMilk ? formatDate(data.latestMilk.date) : "нет контрольных доек"} />
          <Fact label="Средний удой" value={data.avgMilk ? formatKg(data.avgMilk, 1) : "—"} hint="по 5 последним замерам" />
          <Fact label="След. ветмероприятие" value={data.nextPlan ? formatDate(data.nextPlan.due) : "—"} hint={data.nextPlan ? VET_TYPE_LABELS[data.nextPlan.type] : "нет данных"} tone={data.nextPlan && data.nextPlan.days < 0 ? "red" : "gray"} />
          <Fact label="Ожидание молока" value={data.withdrawalUntil ? `до ${formatDate(data.withdrawalUntil)}` : "нет"} hint={data.withdrawalUntil ? "период после лечения" : "лечение не назначено"} tone={data.withdrawalUntil ? "amber" : "gray"} />
        </div>
      </Card>

      {/* Срочные предупреждения по животному */}
      {animal.milkWithdrawalUntil && new Date(animal.milkWithdrawalUntil) >= new Date() && (
        <div className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-[12px] font-semibold text-warning">
          Молоко не сдавать до {formatDate(new Date(animal.milkWithdrawalUntil))} — срок ожидания после антибиотиков.
        </div>
      )}
      {animal.healthStatus === "QUARANTINE" && <div className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[12px] font-semibold text-danger">Животное в карантине.</div>}

      {/* Флаги качества данных */}
      {data.qualityFlags.length > 0 && (
        <div className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-warning">Проверьте перед принятием решения</p>
          <ul className="mt-1 space-y-0.5 text-[12px] leading-relaxed text-ink/80">{data.qualityFlags.map((flag) => <li key={flag}>· {flag}</li>)}</ul>
        </div>
      )}

      {/* Форма добавления/редактирования события */}
      {(showComposer || editing) && (
        <Card id="event-editor" className="ring-1 ring-brand-200">
          <CardHeader title={editing ? `Редактирование: ${editing.entity}` : "Добавить событие"} subtitle={editing ? `Животное № ${animal.inventoryNo}` : `Выберите тип события для № ${animal.inventoryNo} ${animal.name ?? ""}`} />
          <div className="p-5">
            {editing ? (
              <EventForm
                mode="update"
                role={r}
                animal={{ id: animal.id, inventoryNo: animal.inventoryNo, name: animal.name }}
                options={options}
                entity={editing.entity}
                id={editing.id}
                values={editing.values}
                cancelHref={composerAnchor}
                submitLabel="Сохранить изменения"
              />
            ) : (
              <EventForm
                mode="create"
                role={r}
                animal={{ id: animal.id, inventoryNo: animal.inventoryNo, name: animal.name }}
                options={options}
                defaultEntity={undefined}
                submitLabel="Добавить событие"
                cancelHref={composerAnchor}
              />
            )}
          </div>
        </Card>
      )}

      {/* Интерактивная временная шкала */}
      <Card>
        <CardHeader title="Хронология паспорта" subtitle={`${plural(data.timeline.length, ["событие", "события", "событий"])}: рождение → перемещения → осеменения → отёлы → дойки → ветеринария → выбытие`} action={<Badge tone="blue">таймлайн</Badge>} />
        <PassportTimeline items={timelineItems} role={r} animalId={animal.id} animalInventoryNo={animal.inventoryNo} />
      </Card>

      {/* Детальные разделы */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {canSee(r, "reproduction") && (
            <SectionCard title="Воспроизводство" subtitle={`${plural(animal.inseminations.length, ["осеменение", "осеменения", "осеменений"])}`} focused={isFocus(r, "reproduction")} action={<Badge tone={pregnancyTone}>{pregnancy}</Badge>}>
              {animal.inseminations.length ? (
                <div className="table-scroll overflow-x-auto">
                  <table className="table-base min-w-[560px]">
                    <thead><tr><th>Дата</th><th>Бык / семя</th><th>Техник</th><th>УЗИ</th><th className="text-right">Результат</th></tr></thead>
                    <tbody>{animal.inseminations.slice(0, 12).map((row) => (
                      <tr key={row.id}>
                        <td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td>
                        <td className="text-[12px]"><span className="block text-ink">{row.bull?.name ?? row.bullRaw ?? "—"}</span>{row.sexedSemen && <span className="text-[10px] text-muted">семя с заданным полом</span>}</td>
                        <td className="text-[12px] text-muted">{row.technician ?? "—"}</td>
                        <td className="whitespace-nowrap text-[12px] text-muted">{formatDate(row.ultrasoundDate)}</td>
                        <td className="text-right"><Badge tone={row.result === "PREGNANT" ? "green" : row.result === "OPEN" ? "red" : "gray"}>{PREGNANCY_LABELS[row.result] ?? "нет данных"}</Badge></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <EmptyState title="Осеменений нет" description="Животное ещё не осеменяли или данные не выгружены." />}
            </SectionCard>
          )}

          {showMedical && (
            <SectionCard title="Заболевания и лечение" subtitle={`${plural(animal.medicalRecords.length, ["запись", "записи", "записей"])} ветжурнала`} focused={isFocus(r, "medical")}>
              {animal.medicalRecords.length ? (
                <div className="table-scroll overflow-x-auto">
                  <table className="table-base min-w-[640px]">
                    <thead><tr><th>Дата</th><th>Диагноз</th>{showDrugDetails && <th>Препарат</th>}{showDrugDetails && <th>Курс</th>}<th className="text-right">Ожидание по молоку</th></tr></thead>
                    <tbody>{animal.medicalRecords.map((row) => (
                      <tr key={row.id}>
                        <td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td>
                        <td className="text-[12px]"><span className="block font-medium text-ink">{row.diagnosis?.name ?? row.diagnosisRaw ?? "не указан"}</span>{row.diagnosis && <span className="text-[10px] text-muted">{DIAGNOSIS_CATEGORY_LABELS[row.diagnosis.category] ?? row.diagnosis.category}</span>}</td>
                        {showDrugDetails && <td className="text-[12px]"><span className="block text-ink">{row.drug ?? "—"}</span><span className="text-[10px] text-muted">{[row.dose, row.route].filter(Boolean).join(" · ") || "дозировка не указана"}</span></td>}
                        {showDrugDetails && <td className="whitespace-nowrap text-[12px] text-muted">{row.courseDays ? `${row.courseDays} дн.` : "—"}</td>}
                        <td className="whitespace-nowrap text-right text-[12px] text-muted">{row.milkWithdrawalDays !== null ? `${row.milkWithdrawalDays} дн.` : "—"}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <EmptyState title="Ветеринарная история чиста" description="Записей о заболеваниях не найдено." image="/empty-vet.svg" />}
              {!showDrugDetails && <div className="border-t border-line/70 px-5 py-3"><Note>Дозы и препараты скрыты для текущей роли.</Note></div>}
            </SectionCard>
          )}

          {canSee(r, "calvings") && (
            <SectionCard title="Отёлы и потомство" subtitle={`${plural(animal.calvings.length, ["отёл", "отёла", "отёлов"])}`} focused={isFocus(r, "calvings")}>
              {animal.calvings.length ? (
                <div className="table-scroll overflow-x-auto">
                  <table className="table-base min-w-[560px]">
                    <thead><tr><th>Дата</th><th>Лактация</th><th>Телёнок</th><th>Вес</th><th>Ход отёла</th><th className="text-right">Карточка</th></tr></thead>
                    <tbody>{animal.calvings.map((row) => (
                      <tr key={row.id}>
                        <td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td>
                        <td className="text-[12px] text-muted">{row.lactationNo ?? "—"}</td>
                        <td className="text-[12px]">{row.calfSex === "FEMALE" ? "тёлочка" : row.calfSex === "MALE" ? "бычок" : "пол не указан"}</td>
                        <td className="text-[12px] text-muted">{row.calfWeightKg ? `${row.calfWeightKg} кг` : "—"}</td>
                        <td className="text-[12px] text-muted">{CALVING_COURSE_LABELS[row.course ?? "UNKNOWN"] ?? "—"}</td>
                        <td className="text-right">{row.calf ? <Link href={`/animals/${row.calf.inventoryNo}?animal=${row.calf.id}`} className="text-[11px] font-semibold text-brand-700 hover:underline">№ {row.calf.inventoryNo}</Link> : row.calfInventoryNo ? <Link href={`/animals/${row.calfInventoryNo}`} className="text-[11px] font-semibold text-brand-700 hover:underline">№ {row.calfInventoryNo}</Link> : <span className="text-[11px] text-muted">—</span>}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <EmptyState title="Отёлов нет" description="Первотельная или данные об отёлах не выгружены." />}
            </SectionCard>
          )}

          {canSee(r, "milk") && (
            <SectionCard title="Молоко" subtitle={`${plural(animal.milkTests.length, ["контрольная дойка", "контрольные дойки", "контрольных доек"])}`} focused={isFocus(r, "milk")}>
              {data.milkChart.length ? (
                <>
                  <MilkHistoryChart points={data.milkChart} />
                  <div className="table-scroll overflow-x-auto border-t border-line/70">
                    <table className="table-base min-w-[520px]">
                      <thead><tr><th>Дата</th><th className="text-right">Надой</th><th className="text-right">Жир</th><th className="text-right">Белок</th><th className="text-right">SCC</th><th className="text-right">DIM</th></tr></thead>
                      <tbody>{animal.milkTests.slice(0, 10).map((row) => (
                        <tr key={row.id}>
                          <td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td>
                          <td className="text-right text-[12px] font-medium text-ink">{row.milkKg !== null ? `${row.milkKg} кг` : "—"}</td>
                          <td className="text-right text-[12px] text-muted">{formatPercent(row.fatPct, 2)}</td>
                          <td className="text-right text-[12px] text-muted">{formatPercent(row.proteinPct, 2)}</td>
                          <td className={`text-right text-[12px] ${row.scc !== null && row.scc > 400 ? "font-semibold text-danger" : "text-muted"}`}>{formatNumber(row.scc)}</td>
                          <td className="text-right text-[12px] text-muted">{formatNumber(row.dim)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </>
              ) : <EmptyState title="Контрольных доек нет" description="Животное не в лактации или данные не выгружены." />}
            </SectionCard>
          )}

          {canSee(r, "vetPlan") && (
            <SectionCard title="Ветмероприятия" subtitle={`${plural(animal.vetEvents.length, ["запись", "записи", "записей"])}`} focused={isFocus(r, "vetPlan")}>
              {animal.vetEvents.length ? (
                <div className="table-scroll overflow-x-auto">
                  <table className="table-base min-w-[620px]">
                    <thead><tr><th>Дата</th><th>Мероприятие</th><th>Метод / серия</th><th className="text-right">Результат</th></tr></thead>
                    <tbody>{animal.vetEvents.slice(0, 12).map((row) => (
                      <tr key={row.id}>
                        <td className="whitespace-nowrap text-[12px]">{formatDate(row.date)}</td>
                        <td className="text-[12px] font-medium text-ink">{VET_TYPE_LABELS[row.type as VetType] ?? row.typeRaw ?? "—"}</td>
                        <td className="text-[12px] text-muted">{[row.method, row.series ? `сер. ${row.series}` : null].filter(Boolean).join(" · ") || "—"}</td>
                        <td className="text-right"><Badge tone={row.result === "POSITIVE" ? "red" : row.result === "NEGATIVE" ? "green" : "gray"}>{row.result === "POSITIVE" ? "положительно" : row.result === "NEGATIVE" ? "отрицательно" : row.resultRaw ?? "—"}</Badge></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <EmptyState title="Ветмероприятий нет" description="Данные по обработкам не найдены." />}
            </SectionCard>
          )}

          {canSee(r, "movements") && (
            <SectionCard title="Перемещения" subtitle={`${plural(animal.movements.length, ["перемещение", "перемещения", "перемещений"])}`}>
              {animal.movements.length ? (
                <ol className="divide-y divide-line/70">
                  {animal.movements.slice(0, 10).map((row) => (
                    <li key={row.id} className="flex items-start gap-3 px-5 py-3 sm:px-6">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-info" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] text-ink">{row.fromGroup?.name ?? row.fromRaw ?? "—"} <span className="text-muted">→</span> <span className="font-medium">{row.toGroup?.name ?? row.toRaw ?? "—"}</span></p>
                        <p className="text-[11px] text-muted">{formatDate(row.date)}{row.reason ? ` · ${row.reason}` : ""}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : <EmptyState title="Перемещений нет" description="Животное не меняло группу по данным выгрузки." />}
            </SectionCard>
          )}
        </div>

        {/* Правая колонка */}
        <div className="space-y-5">
          <Card>
            <CardHeader title="Происхождение" subtitle="Родители и потомство" />
            <dl className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-1">
              <Fact label="Мать" value={data.mother ? <Link href={`/animals/${data.mother.inventoryNo}`} className="hover:text-brand-700">№ {data.mother.inventoryNo} {data.mother.name ? `· ${data.mother.name}` : ""}</Link> : <span className="text-muted">не указана</span>} hint={data.mother?.inzh ?? "мать восстановлена по отёлам"} />
              <Fact label="Отец" value={data.father ? `${data.father.name ?? "—"} (${data.father.code})` : "не указан"} hint={data.father ? [data.father.breed, data.father.country].filter(Boolean).join(" · ") : undefined} />
              <Fact label="Дата поступления" value={formatDate(animal.arrivalDate)} hint={animal.origin ?? undefined} />
              <Fact label="Страна происхождения" value={animal.originCountryNo ?? "—"} hint={animal.notes ?? undefined} />
            </dl>
            {data.calves.length > 0 && (
              <div className="border-t border-line/70 p-5">
                <p className="eyebrow mb-2">Потомство</p>
                <div className="flex flex-wrap gap-1.5">
                  {data.calves.map((calf) => <Link key={calf.id} href={`/animals/${calf.inventoryNo}?animal=${calf.id}`} className="focus-ring rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-brand-300 hover:text-brand-700">№ {calf.inventoryNo} {calf.name ? `· ${calf.name}` : ""}</Link>)}
                </div>
              </div>
            )}
          </Card>

          {animal.disposal && (
            <Card>
              <CardHeader title="Выбытие" />
              <div className="space-y-3 p-5 text-[12px]">
                <div className="flex items-center justify-between gap-3"><span className="text-muted">Дата</span><span className="font-semibold text-ink">{formatDateLong(animal.disposal.date)}</span></div>
                <div className="flex items-center justify-between gap-3"><span className="text-muted">Вид</span><Badge tone="red">{DISPOSAL_KIND_LABELS[animal.disposal.kind ?? "OTHER"] ?? "—"}</Badge></div>
                <div className="flex items-center justify-between gap-3"><span className="text-muted">Причина</span><span className="max-w-[60%] text-right text-ink">{animal.disposal.reason ?? "—"}</span></div>
              </div>
            </Card>
          )}
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        Паспорт собран из 9 исходных листов Excel и дополняется сотрудниками. Каждое ручное изменение пишется в журнал аудита; см.{" "}
        <Link href="/quality" className="underline decoration-dotted underline-offset-2 hover:text-ink">методику импорта</Link>.
      </p>
    </div>
  );
}
