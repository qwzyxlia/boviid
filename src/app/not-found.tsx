import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-20 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">404</p>
      <h1 className="text-2xl font-bold tracking-[-0.03em] text-ink">Карточка не найдена</h1>
      <p className="max-w-sm text-sm text-muted">
        Возможно, животное с таким номером не выгружено или ссылка устарела. Поищите по инвентарному номеру, ИНЖ
        или кличке в реестре.
      </p>
      <Link
        href="/animals"
        className="focus-ring mt-2 inline-flex h-10 items-center rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
      >
        Перейти в реестр
      </Link>
    </div>
  );
}
