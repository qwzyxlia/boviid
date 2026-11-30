"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Картина по стаду", exact: true },
  { href: "/animals", label: "Реестр животных" },
  { href: "/quality", label: "Качество данных" },
];

export function NavLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return (
    <nav
      className={
        mobile
          ? "flex items-center gap-1 overflow-x-auto whitespace-nowrap"
          : "flex items-center gap-1"
      }
      aria-label="Основная навигация"
    >
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={[
              "focus-ring rounded-lg px-3 py-2 text-[13px] font-medium whitespace-nowrap transition-colors",
              active
                ? "bg-brand-50 text-brand-800"
                : "text-muted hover:bg-canvas hover:text-ink",
            ].join(" ")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
