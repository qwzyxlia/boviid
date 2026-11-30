"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { CurrentUser } from "@/lib/auth/session";
import { canSee, roleLabel, roleShort, roleTone } from "@/lib/roles";
import { logoutAction } from "@/lib/actions/auth";
import { Logo } from "./Logo";

interface NavItem {
  href: string;
  label: string;
  section?: Parameters<typeof canSee>[1];
  roles?: string[];
  icon: React.ReactNode;
}

const ICON_PROPS = { viewBox: "0 0 24 24", fill: "none", className: "h-5 w-5", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

function DashboardIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  );
}
function RegistryIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" />
    </svg>
  );
}
function CowIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M7 5c-2 0-3 1.5-3 4v3a4 4 0 0 0 4 4h.5" /><path d="M17 5c2 0 3 1.5 3 4v3a4 4 0 0 1-4 4h-.5" /><path d="M8 16.5c0 2.5 1.8 4 4 4s4-1.5 4-4" /><path d="M9.5 10h.01M14.5 10h.01" /><path d="M11 13.5h2" />
    </svg>
  );
}
function VetIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M12 5v14M5 12h14" /><path d="M19 4.5 18 7l-2.5.5L17 9l-1.5 1.5" />
    </svg>
  );
}
function DnaIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M8 3c0 6 8 6 8 12-0 6-8 6-8 12" /><path d="M16 3c0 6-8 6-8 12 0 6 8 6 8 12" /><path d="M6.5 7h11M6.5 12h11M6.5 17h11" />
    </svg>
  );
}
function MovementIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M5 7h11l-3-3M19 17H8l3 3" /><path d="M16 7a3 3 0 0 1 0 6M8 11a3 3 0 0 0 0 6" />
    </svg>
  );
}
function QualityIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M9 11l2 2 4-4" /><path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  );
}
function AuditIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M9 12h6M9 16h4M9 8h6" /><rect x="5" y="3" width="14" height="18" rx="2" />
    </svg>
  );
}
function UsersIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
function LogoutIcon() {
  return (
    <svg {...ICON_PROPS} aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" />
    </svg>
  );
}

const NAV: NavItem[] = [
  { href: "/", label: "Дашборд", icon: <DashboardIcon /> },
  { href: "/animals", label: "Реестр КРС", icon: <RegistryIcon /> },
  { href: "/passports", label: "Цифровые паспорта", icon: <CowIcon /> },
  { href: "/vet", label: "Ветеринария", icon: <VetIcon />, roles: ["DIRECTOR", "VET"] },
  { href: "/inseminations", label: "Осеменения", icon: <DnaIcon />, roles: ["DIRECTOR", "ZOOTECHNICIAN"] },
  { href: "/movements", label: "Перемещения", icon: <MovementIcon /> },
  { href: "/tasks", label: "Задачи", icon: <AuditIcon /> },
  { href: "/quality", label: "Качество данных", icon: <QualityIcon />, section: "dataQuality", roles: ["DIRECTOR", "VET", "ZOOTECHNICIAN"] },
  { href: "/audit", label: "Журнал аудита", icon: <AuditIcon />, roles: ["DIRECTOR"] },
  { href: "/users", label: "Пользователи", icon: <UsersIcon />, roles: ["DIRECTOR"] },
];

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

const ROLE_AVATAR: Record<string, string> = {
  DIRECTOR: "bg-brand-100 text-brand-800",
  VET: "bg-danger-soft text-danger",
  ZOOTECHNICIAN: "bg-info-soft text-info",
  OPERATOR: "bg-warning-soft text-warning",
};

export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showMessages, setShowMessages] = useState(false);

  const items = useMemo(
    () =>
      NAV.filter((item) => {
        if (item.roles && !item.roles.includes(user.role)) return false;
        if (item.section && !canSee(user.role, item.section)) return false;
        return true;
      }),
    [user.role],
  );

  const messages = useMemo(() => {
    const list: string[] = [];
    const denied = searchParams.get("denied");
    if (denied) list.push(`Недостаточно прав для раздела «${denied}».`);
    const reverted = searchParams.get("reverted");
    if (reverted) list.push(`Запись №${reverted} отменена, журнал дополнен.`);
    const error = searchParams.get("error");
    if (error) list.push(error);
    return list;
  }, [searchParams]);

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarWidth = collapsed ? "w-[72px]" : "w-[248px]";

  return (
    <div className="min-h-screen">
      {/* Верхняя панель */}
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            className="btn-secondary h-9 w-9 px-0 lg:hidden"
            onClick={() => setMobileOpen((value) => !value)}
            aria-label="Меню"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <Logo compact />
          </div>
          <h2 className="hidden truncate text-sm font-semibold text-ink lg:block">
            {items.find((item) => isActive(item.href))?.label ?? "BoviID"}
          </h2>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {messages.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  className="btn-secondary relative h-9 w-9 px-0"
                  aria-label="Уведомления"
                  onClick={() => setShowMessages((value) => !value)}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-danger" />
                </button>
                {showMessages && (
                  <div className="absolute right-0 top-11 w-72 rounded-xl border border-line bg-white p-3 shadow-pop">
                    {messages.map((message, index) => (
                      <p key={index} className="rounded-lg bg-canvas p-2 text-[12px] text-ink">{message}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center gap-2 rounded-lg border border-line bg-white px-2 py-1.5">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold ${ROLE_AVATAR[user.role] ?? ""}`}>
                {initials(user.fullName) || roleShort(user.role)}
              </span>
              <span className="hidden min-w-0 sm:block">
                <span className="block max-w-[140px] truncate text-[12px] font-semibold text-ink">{user.fullName}</span>
                <span className="block text-[10px] text-muted">{roleLabel(user.role)}</span>
              </span>
            </div>
            <form action={logoutAction}>
              <button className="btn-secondary h-9 px-3 text-[12px]" aria-label="Выйти">
                <LogoutIcon />
                <span className="hidden sm:inline">Выйти</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={`no-print hidden shrink-0 border-r border-line bg-white lg:block ${sidebarWidth} ${
            collapsed ? "" : ""
          }`}
        >
          <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              {!collapsed && <Logo />}
              <button
                type="button"
                className="btn-secondary h-8 w-8 px-0"
                onClick={() => setCollapsed((value) => !value)}
                aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={collapsed ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} /></svg>
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={`focus-ring flex h-11 items-center gap-3 rounded-lg px-3 text-[13px] font-semibold transition-colors ${
                      active ? "bg-brand-100 text-brand-800" : "text-muted hover:bg-canvas hover:text-ink"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    {item.icon}
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
            {!collapsed && (
              <div className="border-t border-line p-3">
                <div className="rounded-lg bg-canvas p-3 text-[11px] leading-relaxed text-muted">
                  <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    roleTone(user.role) === "green" ? "bg-brand-100 text-brand-800" : roleTone(user.role) === "red" ? "bg-danger-soft text-danger" : roleTone(user.role) === "blue" ? "bg-info-soft text-info" : "bg-warning-soft text-warning"
                  }`}>{roleLabel(user.role)}</span>
                  <p>{user.assignedGroupName ? `Группа: ${user.assignedGroupName}` : "Все группы хозяйства"}</p>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Мобильное меню */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMobileOpen(false)}>
            <div className="absolute inset-0 bg-black/30" />
            <aside className="absolute left-0 top-0 h-full w-72 bg-white" onClick={(event) => event.stopPropagation()}>
              <nav className="space-y-1 p-3">
                {items.map((item) => (
                  <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={`focus-ring flex h-11 items-center gap-3 rounded-lg px-3 text-[13px] font-semibold ${isActive(item.href) ? "bg-brand-100 text-brand-800" : "text-muted"}`}>
                    {item.icon}<span>{item.label}</span>
                  </Link>
                ))}
              </nav>
            </aside>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 sm:px-6 lg:pt-8">
            {children}
          </main>
          <footer className="border-t border-line bg-white">
            <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p><span className="font-semibold text-ink">BoviID</span> · операционная платформа «Цифровой паспорт КРС». Данные загружены из Excel и дополняются сотрудниками.</p>
              <div className="flex items-center gap-4">
                <Link href="/quality" className="hover:text-ink">Методика импорта</Link>
                <Link href="/audit" className="hover:text-ink">Аудит</Link>
                <span className="text-muted/60">v0.2</span>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
