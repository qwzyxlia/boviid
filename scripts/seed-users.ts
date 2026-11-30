import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth/password";

/**
 * Создаёт демо-аккаунты для всех 4 ролей. Не перетирает существующих
 * пользователей. Пароль берётся только из окружения: в коде секретов нет.
 * Перед запуском задайте SEED_ADMIN_PASSWORD в .env (см. .env.example).
 */
const PASSWORD = process.env.SEED_ADMIN_PASSWORD;

if (!PASSWORD || PASSWORD.length < 8) {
  console.error(
    "SEED_ADMIN_PASSWORD не задан или короче 8 символов. Добавьте его в .env — пароль в коде не хранится.",
  );
  process.exit(1);
}

const milking = await prisma.herdGroup.findFirst({ where: { category: "MILKING" }, select: { id: true } });

const seed = [
  { email: "director@boviid.kz", fullName: "Айгуль Смагулова", role: "DIRECTOR", assignedGroupId: null },
  { email: "vet@boviid.kz", fullName: "Ковальчук А.В.", role: "VET", assignedGroupId: null },
  { email: "zoo@boviid.kz", fullName: "Ержан Ахметов", role: "ZOOTECHNICIAN", assignedGroupId: null },
  { email: "operator@boviid.kz", fullName: "Мадина Ким", role: "OPERATOR", assignedGroupId: milking?.id ?? null },
];

for (const user of seed) {
  const existing = await prisma.user.findUnique({ where: { email: user.email }, select: { id: true } });
  if (existing) {
    console.log(`пропуск, уже есть: ${user.email}`);
    continue;
  }
  await prisma.user.create({
    data: {
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      assignedGroupId: user.assignedGroupId,
      passwordHash: hashPassword(PASSWORD),
    },
  });
  console.log(`создан: ${user.email} · ${user.role}`);
}

await prisma.$disconnect();
