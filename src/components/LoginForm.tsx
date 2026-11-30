"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, type AuthActionState } from "@/lib/actions/auth";
import { EMPTY_AUTH_STATE } from "@/lib/action-state";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary h-12 w-full text-[15px]" disabled={pending}>
      {pending ? "Входим…" : "Войти"}
    </button>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginAction, EMPTY_AUTH_STATE);
  const current = state as AuthActionState;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? "/"} />
      <div>
        <label className="field-label" htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="input-base h-12"
          placeholder="name@farm.kz"
        />
      </div>
      <div>
        <label className="field-label" htmlFor="password">Пароль</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="input-base h-12"
          placeholder="••••••••"
        />
      </div>
      {current.message && !current.ok && (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-[12px] font-medium text-danger" role="alert">
          {current.message}
        </p>
      )}
      <SubmitButton />
    </form>
  );
}
