import { requireDirector } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, Badge, EmptyState } from "@/components/ui";
import { CreateUserForm } from "@/components/CreateUserForm";
import { toggleUserAction } from "@/lib/actions/auth";
import { roleLabel, type Role } from "@/lib/roles";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const actor = await requireDirector();
  const [users, groups] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" }, include: { assignedGroup: { select: { name: true } } } }),
    prisma.herdGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Руководитель</p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-ink">Пользователи и роли</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">RBAC: руководитель, ветврач, зоотехник, оператор. Доступ можно отключить; роль проверяется на сервере для каждой мутации.</p>
      </div>

      <Card><CardHeader title="Создать пользователя" subtitle="Руководитель приглашает сотрудника" /><div className="p-5"><CreateUserForm groups={groups} /></div></Card>

      <Card>
        <CardHeader title="Список пользователей" subtitle={`${users.length}`} />
        <div className="table-scroll overflow-x-auto">
          <table className="table-base min-w-[640px]">
            <thead><tr><th>Имя</th><th>Email</th><th>Роль</th><th>Группа</th><th>Доступ</th><th className="text-right">Создан</th></tr></thead>
            <tbody>{users.map((user) => (
              <tr key={user.id}>
                <td className="text-[12px] font-semibold text-ink">{user.fullName}{user.id === actor.id && <span className="ml-1 text-[10px] text-muted">(вы)</span>}</td>
                <td className="text-[12px] text-muted">{user.email}</td>
                <td><Badge tone="green">{roleLabel((user.role as Role) ?? "OPERATOR")}</Badge></td>
                <td className="text-[12px] text-muted">{user.assignedGroup?.name ?? "Все группы"}</td>
                <td>
                  <form action={toggleUserAction}>
                    <input type="hidden" name="id" value={user.id} />
                    {user.id !== actor.id ? <button className="btn-secondary h-8 px-3 text-[11px]">{user.isActive ? "Отключить" : "Включить"}</button> : <Badge tone="green">активен</Badge>}
                  </form>
                </td>
                <td className="text-right text-[11px] text-muted">{formatDate(user.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
