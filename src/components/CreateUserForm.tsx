"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createUserAction, type AuthActionState } from "@/lib/actions/auth";
import { EMPTY_AUTH_STATE } from "@/lib/action-state";
import { ROLES } from "@/lib/roles";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button className="btn-primary h-11 px-4" disabled={pending}>{pending ? "Создаём…" : "Создать пользователя"}</button>;
}

export function CreateUserForm({ groups }: { groups: Array<{ id: number; name: string }> }) {
  const [state, action] = useActionState(createUserAction, EMPTY_AUTH_STATE);
  const current = state as AuthActionState;
  const errors = current.errors ?? {};

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="fullName">Имя и фамилия</label>
          <input id="fullName" name="fullName" required className="input-base" />
          {errors.fullName && <p className="mt-1 text-[11px] text-danger">{errors.fullName}</p>}
        </div>
        <div>
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required className="input-base" />
          {errors.email && <p className="mt-1 text-[11px] text-danger">{errors.email}</p>}
        </div>
        <div>
          <label className="field-label" htmlFor="password">Пароль (8+ символов)</label>
          <input id="password" name="password" type="password" required minLength={8} className="input-base" />
          {errors.password && <p className="mt-1 text-[11px] text-danger">{errors.password}</p>}
        </div>
        <div>
          <label className="field-label" htmlFor="confirm">Повторите пароль</label>
          <input id="confirm" name="confirm" type="password" required minLength={8} className="input-base" />
          {errors.confirm && <p className="mt-1 text-[11px] text-danger">{errors.confirm}</p>}
        </div>
        <div>
          <label className="field-label" htmlFor="role">Роль</label>
          <select id="role" name="role" className="input-base" defaultValue="OPERATOR">
            {ROLES.map((role) => <option key={role.id} value={role.id}>{role.label}</option>)}
          </select>
          {errors.role && <p className="mt-1 text-[11px] text-danger">{errors.role}</p>}
        </div>
        <div>
          <label className="field-label" htmlFor="assignedGroupId">Закреплённая группа (для ветврача)</label>
          <select id="assignedGroupId" name="assignedGroupId" className="input-base" defaultValue="">
            <option value="">Все группы</option>
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
        </div>
      </div>
      {current.message && <p className={`rounded-lg px-3 py-2 text-[12px] font-medium ${current.ok ? "bg-brand-100 text-brand-800" : "bg-danger-soft text-danger"}`}>{current.message}</p>}
      <SubmitButton />
    </form>
  );
}
