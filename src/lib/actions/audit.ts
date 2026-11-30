"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireDirector } from "@/lib/auth/session";
import { revertAuditEntry } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { readInt, readString } from "@/lib/validation";

/**
 * Отмена ошибочной записи руководителем. Действие доступно только DIRECTOR:
 * проверка выполняется здесь, даже если кнопка скрыта в UI.
 *
 * Параметр back позволяет вернуть руководителя в тот раздел, откуда он нажал
 * «Отменить» (лента на дашборде или полный журнал). Разрешены только два
 * внутренних адреса — открытый редирект подставить нельзя.
 */
export async function revertAuditAction(formData: FormData): Promise<void> {
  const actor = await requireDirector();
  const id = readInt(formData, "id");
  const back = readString(formData, "back") === "/" ? "/" : "/audit";
  if (!id) redirect(`${back}?error=` + encodeURIComponent("Некорректная запись"));

  try {
    const result = await revertAuditEntry(id, actor);
    revalidatePath("/");
    revalidatePath("/audit");
    revalidatePath("/animals");
    if (result.animalId) {
      const animal = await prisma.animal.findUnique({
        where: { id: result.animalId },
        select: { inventoryNo: true },
      });
      if (animal) revalidatePath(`/animals/${animal.inventoryNo}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Не удалось отменить запись";
    // redirect() бросает служебное исключение NEXT_REDIRECT — оно должно
    // выйти наружу, поэтому успешный редирект стоит после try/catch.
    redirect(`${back}?error=${encodeURIComponent(message)}`);
  }
  redirect(`${back}?reverted=${id}`);
}
