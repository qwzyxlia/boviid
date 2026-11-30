import Link from "next/link";

/**
 * Логотип нарисован inline, чтобы не тянуть картинку и не зависеть от сети.
 * Мотив — голова коровы + молодой лист (агро-тех, экология).
 */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="focus-ring flex items-center gap-2.5 rounded-lg">
      <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-brand-700 shadow-sm">
        <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none" aria-hidden="true">
          <path
            d="M11.5 15.2c-1.2.2-2.4 1.2-2.4 2.6 0 1.5 1.2 2.5 2.7 2.5M28.5 15.2c1.2.2 2.4 1.2 2.4 2.6 0 1.5-1.2 2.5-2.7 2.5"
            stroke="#D3EC7C"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M13 13.6c0-2.6 2.9-4.3 7-4.3s7 1.7 7 4.3v7.1c0 5-3 8.3-7 8.3s-7-3.3-7-8.3v-7.1Z"
            stroke="white"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M16 28.4c.9 1.3 2.3 2 4 2s3.1-.7 4-2" stroke="#D3EC7C" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="17.2" cy="18.2" r="1.15" fill="white" />
          <circle cx="22.8" cy="18.2" r="1.15" fill="white" />
          <path d="M18.2 25.3c.5.4 1.1.6 1.8.6s1.3-.2 1.8-.6" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M18.1 13.2c-.8-1.6-.4-2.7.7-3.2M21.9 13.2c.8-1.6.4-2.7-.7-3.2" stroke="#D3EC7C" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[17px] font-bold tracking-[-0.03em] text-ink">
            Bovi<span className="text-brand-700">ID</span>
          </span>
          <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
            цифровой паспорт КРС
          </span>
        </span>
      )}
    </Link>
  );
}
