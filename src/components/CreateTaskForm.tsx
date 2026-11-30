"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createTaskAction, type TaskActionState } from "@/lib/actions/tasks";

function SubmitButton() { const { pending } = useFormStatus(); return <button className="btn-primary h-11 px-4" disabled={pending}>{pending ? "…" : "Назначить задачу"}</button>; }

export function CreateTaskForm({ users, animals }: { users: Array<{ id: number; fullName: string; role: string }>; animals: Array<{ id: number; inventoryNo: number; name: string | null }> }) {
  const [state, action] = useActionState(createTaskAction, { ok: false, message: "" } as TaskActionState);
  return (
    <form action={action} className="space-y-3">
      <div><label className="field-label" htmlFor="title">Что сделать</label><input id="title" name="title" required minLength={3} className="input-base" placeholder="Проверить УЗИ коровы №1855" /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="field-label" htmlFor="assigneeId">Исполнитель</label><select id="assigneeId" name="assigneeId" className="input-base"><option value="">— не выбран —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.fullName} · {u.role}</option>)}</select></div>
        <div><label className="field-label" htmlFor="dueDate">Срок</label><input id="dueDate" name="dueDate" type="date" className="input-base" /></div>
        <div className="sm:col-span-2"><label className="field-label" htmlFor="animalId">Животное (необязательно)</label><select id="animalId" name="animalId" className="input-base"><option value="">— без привязки —</option>{animals.slice(0, 300).map((a) => <option key={a.id} value={a.id}>№ {a.inventoryNo} {a.name ?? ""}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="field-label" htmlFor="note">Примечание</label><input id="note" name="note" className="input-base" /></div>
      </div>
      {state.message && <p className={`rounded-lg px-3 py-2 text-[12px] ${state.ok ? "bg-brand-100 text-brand-800" : "bg-danger-soft text-danger"}`}>{state.message}</p>}
      <SubmitButton />
    </form>
  );
}
