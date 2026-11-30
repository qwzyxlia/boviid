import Link from "next/link";
import { Badge } from "@/components/ui";
import { formatRelative } from "@/lib/format";
import { ACTION_LABELS, ENTITY_LABELS, roleLabel, type Entity, type Role } from "@/lib/roles";
import { revertAuditAction } from "@/lib/actions/audit";

export interface AuditFeedItemView {
  id: number;
  action: string;
  entity: string;
  entityId: number | null;
  animalId: number | null;
  animalInventoryNo: number | null;
  animalName: string | null;
  actorName: string;
  actorRole: string;
  summary: string;
  createdAt: Date;
  revertedAt: Date | null;
}

const ACTION_TONES: Record<string, "green" | "red" | "amber" | "blue" | "gray"> = {
  CREATE: "green",
  UPDATE: "blue",
  DELETE: "red",
  REVERT: "amber",
  LOGIN: "gray",
  REGISTER: "green",
  USER_CREATE: "green",
  USER_UPDATE: "blue",
};

const REVERTABLE = new Set(["CREATE", "UPDATE", "DELETE"]);

/**
 * Лента изменений: «Ветврач Ковальчук А.В. добавил(а) Ветжурнал корове №1048
 * 5 минут назад». Руководитель может отменить запись прямо из ленты — действие
 * всё равно проверяет роль на сервере.
 */
export function AuditFeed({
  items,
  canRevert = false,
}: {
  items: AuditFeedItemView[];
  canRevert?: boolean;
}) {
  if (!items.length) {
    return (
      <p className="px-5 py-6 text-center text-[12px] text-muted">
        Пока нет записей в журнале. Изменения сотрудников появятся здесь.
      </p>
    );
  }

  return (
    <ol className="divide-y divide-line/70">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 px-5 py-3 sm:px-6">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              roleToneByRole(item.actorRole) ?? "bg-canvas"
            }`}
          >
            {roleLabel((item.actorRole as Role) ?? "OPERATOR").slice(0, 2)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] leading-relaxed text-ink">
              <span className="font-semibold">{item.actorName}</span>{" "}
              <span className="text-muted">{ACTION_LABELS[item.action] ?? item.action}</span>{" "}
              <span className="font-medium">
                {ENTITY_LABELS[(item.entity as Entity) ?? "Animal"] ?? item.entity}
              </span>
              {item.animalInventoryNo !== null && (
                <>
                  {" "}корове{" "}
                  {item.animalId ? (
                    <Link
                      href={`/animals/${item.animalInventoryNo}?animal=${item.animalId}`}
                      className="font-mono font-semibold text-brand-700 hover:underline"
                    >
                      № {item.animalInventoryNo}
                    </Link>
                  ) : (
                    <span className="font-mono">№ {item.animalInventoryNo}</span>
                  )}
                </>
              )}
              <span className="mt-0.5 block text-[11px] text-muted">{item.summary}</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={ACTION_TONES[item.action] ?? "gray"}>
                {ACTION_LABELS[item.action] ?? item.action}
              </Badge>
              <span className="text-[10px] text-muted">
                {formatRelative(item.createdAt)} · {roleLabel((item.actorRole as Role) ?? "OPERATOR")}
              </span>
              {item.revertedAt && <Badge tone="amber">отменено</Badge>}
              {canRevert &&
                !item.revertedAt &&
                REVERTABLE.has(item.action) &&
                item.entityId &&
                item.entity !== "User" && (
                  <form action={revertAuditAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="back" value="/" />
                    <button className="text-[10px] font-semibold text-danger hover:underline">
                      Отменить
                    </button>
                  </form>
                )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function roleToneByRole(role: string): string {
  switch (role) {
    case "DIRECTOR":
      return "bg-brand-100 text-brand-800";
    case "VET":
      return "bg-danger-soft text-danger";
    case "ZOOTECHNICIAN":
      return "bg-info-soft text-info";
    case "OPERATOR":
      return "bg-warning-soft text-warning";
    default:
      return "bg-canvas text-muted";
  }
}
