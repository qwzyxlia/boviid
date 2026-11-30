import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Logo } from "@/components/Logo";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ next?: string; denied?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const hasUsers = (await prisma.user.count()) > 0;

  return (
    <div className="mx-auto grid min-h-screen max-w-[1280px] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Форма */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-10 lg:px-14">
        <Logo />
        <div className="mt-10 max-w-[400px]">
          <p className="eyebrow">Цифровой паспорт КРС</p>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-0.03em] text-ink">Вход в BoviID</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Операционная платформа хозяйства: внесение событий, контроль здоровья и стада в реальном времени.
          </p>

          {query.denied && (
            <p className="mt-4 rounded-lg bg-warning-soft px-3 py-2 text-[12px] text-warning">
              Недостаточно прав для раздела. Войдите под нужной ролью.
            </p>
          )}

          <div className="mt-8">
            <LoginForm next={query.next} />
          </div>

          {!hasUsers && (
            <p className="mt-5 text-[12px] leading-relaxed text-muted">
              Пользователей ещё нет.{" "}
              <Link href="/register" className="font-semibold text-brand-700 hover:underline">
                Создать первого руководителя →
              </Link>
            </p>
          )}

          <p className="mt-6 text-[11px] leading-relaxed text-muted">
            Демо-аккаунты после <span className="code">npm run seed:users</span>: director / vet / zoo / operator
            @boviid.kz. Пароль берётся из <span className="code">SEED_ADMIN_PASSWORD</span> в{" "}
            <span className="code">.env</span> — в коде секретов нет.
          </p>
        </div>
      </div>

      {/* Визуальная панель: ферма + зелёный градиент. SVG лежит в public,
          поэтому не зависит от стоковых фото и весит несколько килобайт. */}
      <div className="relative hidden min-h-[640px] overflow-hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-farm.svg"
          alt="Современная ферма: зоотехник с планшетом и голштинская корова"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-brand-700/15 via-brand-700/25 to-brand-900/60" />
        <div className="relative flex h-full items-end p-8 xl:p-12">
          <div className="w-full max-w-[460px] rounded-2xl border border-white/25 bg-white/10 p-6 text-white backdrop-blur-md">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-100">
              Clean Agro-SaaS
            </p>
            <h2 className="mt-3 text-2xl font-bold leading-snug">
              Данные по каждому животному — в одном месте
            </h2>
            <ul className="mt-5 space-y-2.5 text-[13px] text-white/85">
              <li className="flex gap-2"><span className="text-brand-200">●</span> 9–10 Excel-листов → единая реляционная модель</li>
              <li className="flex gap-2"><span className="text-brand-200">●</span> Здорова / лечение / карантин / ожидание молока</li>
              <li className="flex gap-2"><span className="text-brand-200">●</span> RBAC: руководитель, ветврач, зоотехник, оператор</li>
              <li className="flex gap-2"><span className="text-brand-200">●</span> Журнал аудита и отмена ошибочных записей</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
