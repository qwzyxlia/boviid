import Link from "next/link";
import type { ReactNode } from "react";
import { STATUS_TONES } from "@/lib/domain";

// ---------------------------------------------------------------------------
// Мелкие переиспользуемые элементы интерфейса. Держим их в одном файле,
// чтобы страницы читались как разметка, а не как набор div-ов.
// ---------------------------------------------------------------------------

export type Tone = "green" | "red" | "amber" | "gray" | "blue";

const TONE_CLASSES: Record<Tone, string> = {
  green: "bg-brand-50 text-brand-800 ring-brand-200",
  red: "bg-[#FBEDEB] text-danger ring-[#F0D3CF]",
  amber: "bg-[#FBF3E2] text-warning ring-[#EEDFBC]",
  gray: "bg-canvas text-muted ring-line",
  blue: "bg-[#EDF4F8] text-info ring-[#D3E3EC]",
};

export function Badge({
  children,
  tone = "gray",
  dot = false,
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status, label }: { status: string; label: string }) {
  const tone = (STATUS_TONES as Record<string, Tone>)[status] ?? "gray";
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
}

export function Card({
  children,
  className = "",
  as: Tag = "section",
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
  id?: string;
}) {
  return (
    <Tag id={id} className={`card ${className}`}>
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  eyebrow,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/70 px-5 py-4 sm:px-6">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  tone = "gray",
  icon,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  accent?: boolean;
}) {
  const valueTone =
    tone === "green"
      ? "text-brand-700"
      : tone === "red"
        ? "text-danger"
        : tone === "amber"
          ? "text-warning"
          : "text-ink";

  return (
    <div
      className={`card flex flex-col justify-between gap-3 p-5 ${
        accent ? "ring-1 ring-brand-200" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
        {icon && <span className="text-muted/70">{icon}</span>}
      </div>
      <div>
        <p className={`text-[28px] font-bold leading-none tracking-[-0.03em] ${valueTone}`}>
          {value}
          {unit && <span className="ml-1 text-sm font-semibold text-muted">{unit}</span>}
        </p>
        {hint && <p className="mt-2 text-xs leading-relaxed text-muted">{hint}</p>}
      </div>
    </div>
  );
}

export function ProgressBar({
  value,
  tone = "green",
  className = "",
}: {
  value: number;
  tone?: "green" | "red" | "amber" | "gray";
  className?: string;
}) {
  const color =
    tone === "red"
      ? "bg-danger"
      : tone === "amber"
        ? "bg-warning"
        : tone === "gray"
          ? "bg-muted/50"
          : "bg-brand-500";
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-line ${className}`}>
      <div
        className={`h-full rounded-full ${color}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  image,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  image?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {image ? (
        // Локальная SVG-иллюстрация: обычный <img>, чтобы не включать
        // dangerouslyAllowSVG в оптимизаторе next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          width={220}
          height={142}
          className="mb-1 h-[120px] w-auto"
          aria-hidden="true"
        />
      ) : (
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-canvas text-muted">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
            <path
              d="M12 7v5m0 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="max-w-md text-xs text-muted">{description}</p>}
      {action}
    </div>
  );
}

export function LinkButton({
  href,
  children,
  variant = "secondary",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
}) {
  return (
    <Link
      href={href}
      className={[
        "focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors",
        variant === "primary"
          ? "bg-brand-700 text-white hover:bg-brand-800"
          : "border border-line bg-white text-ink hover:bg-canvas",
      ].join(" ")}
    >
      {children}
    </Link>
  );
}

/** Компактная строка «подпись — значение» для карточек паспорта. */
export function Fact({
  label,
  value,
  hint,
  tone = "gray",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
}) {
  const color =
    tone === "green"
      ? "text-brand-700"
      : tone === "red"
        ? "text-danger"
        : tone === "amber"
          ? "text-warning"
          : "text-ink";
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</dt>
      <dd className={`mt-1 truncate text-sm font-semibold ${color}`}>{value}</dd>
      {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

export function Divider() {
  return <div className="h-px w-full bg-line/70" />;
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
      {children}
    </p>
  );
}
