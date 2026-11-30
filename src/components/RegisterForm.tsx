"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { registerAction, type AuthActionState } from "@/lib/actions/auth";
import { EMPTY_AUTH_STATE } from "@/lib/action-state";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary h-12 w-full text-[15px]" disabled={pending}>
      {pending ? "Создаём…" : "Стать руководителем"}
    </button>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, EMPTY_AUTH_STATE);
  const current = state as AuthActionState;
  const errors = current.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="field-label" htmlFor="fullName">Имя и фамилия</label>
        <input id="fullName" name="fullName" required className="input-base h-12" placeholder="Айгуль Смагулова" />
        {errors.fullName && <p className="mt-1 text-[11px] text-danger">{errors.fullName}</p>}
      </div>
      <div>
        <label className="field-label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required className="input-base h-12" placeholder="name@farm.kz" />
        {errors.email && <p className="mt-1 text-[11px] text-danger">{errors.email}</p>}
      </div>
      <div>
        <label className="field-label" htmlFor="password">Пароль (минимум 8 символов)</label>
        <input id="password" name="password" type="password" required minLength={8} className="input-base h-12" />
        {errors.password && <p className="mt-1 text-[11px] text-danger">{errors.password}</p>}
      </div>
      <div>
        <label className="field-label" htmlFor="confirm">Повторите пароль</label>
        <input id="confirm" name="confirm" type="password" required minLength={8} className="input-base h-12" />
        {errors.confirm && <p className="mt-1 text-[11px] text-danger">{errors.confirm}</p>}
      </div>
      {current.message && !current.ok && (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-[12px] font-medium text-danger" role="alert">{current.message}</p>
      )}
      <SubmitButton />
    </form>
  );
}
