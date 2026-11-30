import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Logo } from "@/components/Logo";
import { RegisterForm } from "@/components/RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const hasUsers = (await prisma.user.count()) > 0;

  return (
    <div className="mx-auto max-w-[460px] px-6 py-12">
      <Logo />
      <div className="mt-10">
        <p className="eyebrow">Первый запуск</p>
        <h1 className="mt-2 text-[28px] font-bold tracking-[-0.03em] text-ink">
          {hasUsers ? "Регистрация закрыта" : "Создать руководителя"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {hasUsers
            ? "Новых пользователей создаёт руководитель в разделе «Пользователи». Войдите и пригласите сотрудника."
            : "Первый пользователь получает роль «Руководитель» и может затем создавать аккаунты для ветврача, зоотехника и оператора."}
        </p>
      </div>

      {!hasUsers ? (
        <div className="mt-8"><RegisterForm /></div>
      ) : (
        <Link href="/login" className="btn-primary mt-8 inline-flex">Перейти ко входу</Link>
      )}
    </div>
  );
}
