import Link from "next/link";
import { Badge } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { can, ENTITY_LABELS, type Entity, type Role } from "@/lib/roles";
import { deleteEventAction } from "@/lib/actions/events";

export interface PassportTimelineItem {
  key: string;
  date: Date;
  kind: string;
  title: string;
  detail: string;
  badge?: string;
  tone: "green" | "red" | "amber" | "gray" | "blue";
  related?: { href: string; label: string };
  entity?: Entity;
  entityId?: number;
  author?: string | null;
  source?: string | null;
}

const TONE_TEXT: Record<string, string> = {
  green: "text-brand-600",
  red: "text-danger",
  amber: "text-warning",
  blue: "text-info",
  gray: "text-muted",
};

const TONE_BORDER: Record<string, string> = {
  green: "border-brand-500",
  red: "border-danger",
  amber: "border-warning",
  blue: "border-info",
  gray: "border-muted",
};

const TONE_DOT: Record<string, string> = {
  green: "bg-brand-500",
  red: "bg-danger",
  amber: "bg-warning",
  blue: "bg-info",
  gray: "bg-muted/50",
};

const TONE_COLOR: Record<string, string> = {
  green: "#10B981",
  red: "#EF4444",
  amber: "#F59E0B",
  blue: "#3B82F6",
  gray: "#94A3B8",
};

// Иконки типов событий: рождение, перемещение, осеменение, отёл, дойка, укол.
function KindIcon({ kind }: { kind: string }) {
  const props = { viewBox: "0 0 24 24", className: "h-3.5 w-3.5", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (kind === "birth") return <svg {...props}><circle cx="12" cy="12" r="8" /><path d="M12 8v8M8 12h8" /></svg>;
  if (kind === "movement") return <svg {...props}><path d="M5 7h11l-3-3M19 17H8l3 3" /></svg>;
  if (kind === "insemination") return <svg {...props}><path d="M8 3c0 6 8 6 8 12 0 6-8 6-8 12M16 3c0 6-8 6-8 12 0 6 8 6 8 12" /></svg>;
  if (kind === "calving") return <svg {...props}><path d="M12 8a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM12 17v4" /></svg>;
  if (kind === "milk") return <svg {...props}><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z" /></svg>;
  if (kind === "medical") return <svg {...props}><path d="M12 5v14M5 12h14" /></svg>;
  if (kind === "vet") return <svg {...props}><path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
  if (kind === "disposal") return <svg {...props}><path d="M4 7h16M9 7V5h6v2M7 7v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7" /></svg>;
  return <svg {...props}><circle cx="12" cy="12" r="4" /></svg>;
}

/**
 * Интерактивная временная шкала паспорта. Слева — дата и иконка события,
 * справа — карточка. Линия и бейдж меняют цвет по типу. Событие можно
 * открыть на редактирование или удалить, если у роли есть право; право
 * перепроверяется на сервере в server action.
 */
export function PassportTimeline({ items, role, animalId, animalInventoryNo }: { items: PassportTimelineItem[]; role: Role; animalId: number; animalInventoryNo: number }) {
  if (!items.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/empty-vet.svg"
          alt=""
          width={200}
          height={129}
          className="h-[110px] w-auto"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-ink">Событий пока нет</p>
        <p className="max-w-sm text-xs leading-relaxed text-muted">
          Данные за этот период не внесены. Попросите оператора добавить информацию или добавьте первое событие.
        </p>
      </div>
    );
  }

  return (
    <ol className="px-5 py-4 sm:px-6">
      {items.map((item, index) => {
        const canEdit = Boolean(item.entity && item.entityId && can(role, item.entity, "update"));
        const canDelete = Boolean(item.entity && item.entityId && can(role, item.entity, "delete"));
        const baseHref = `/animals/${animalInventoryNo}?animal=${animalId}`;
        return (
          <li key={item.key} className="relative flex gap-3 pb-4 last:pb-2" id={item.entity && item.entityId ? `event-${item.entity}-${item.entityId}` : undefined}>
            {index < items.length - 1 && <span className="absolute left-[8px] top-3 h-full w-px" style={{ background: TONE_COLOR[item.tone] ?? "#94A3B8", opacity: 0.35 }} aria-hidden="true" />}
            <span className={`relative z-10 mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 bg-white ring-4 ring-white ${TONE_BORDER[item.tone] ?? "border-muted"} ${TONE_TEXT[item.tone] ?? "text-muted"}`}>
              <KindIcon kind={item.kind} />
            </span>
            <div className="min-w-0 flex-1 rounded-lg border border-transparent px-1 py-0.5 hover:border-line hover:bg-canvas/60">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <p className="text-[12px] font-semibold text-ink">{item.title}</p>
                <p className="text-[10px] text-muted">{formatDate(item.date)}</p>
              </div>
              {item.detail && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{item.detail}</p>}
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {item.badge && <Badge tone={item.tone}>{item.badge}</Badge>}
                {item.entity && <span className="text-[10px] text-muted">{ENTITY_LABELS[item.entity]}</span>}
                {item.source === "MANUAL" && <Badge tone="green">внесено вручную</Badge>}
                {item.source === "IMPORT" && <span className="text-[10px] text-muted">из Excel</span>}
                {item.author && <span className="text-[10px] text-muted">· {item.author}</span>}
                {item.related && <Link href={item.related.href} className="text-[11px] font-medium text-brand-700 hover:underline">→ {item.related.label}</Link>}
              </div>
              {(canEdit || canDelete) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <Link href={`${baseHref}&edit=${item.entity}-${item.entityId}#event-editor`} className="focus-ring inline-flex h-7 items-center rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-ink hover:bg-canvas">
                      Изменить
                    </Link>
                  )}
                  {canDelete && (
                    <form action={deleteEventAction}>
                      <input type="hidden" name="entity" value={item.entity} />
                      <input type="hidden" name="id" value={item.entityId} />
                      <button className="focus-ring inline-flex h-7 items-center rounded-md border border-danger/30 bg-white px-2 text-[11px] font-semibold text-danger hover:bg-danger-soft" type="submit">
                        Удалить
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
