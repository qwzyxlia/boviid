#!/bin/sh
set -e

# Prisma разрешает относительный file:./dev.db от каталога prisma/.
# Абсолютный путь (например, file:/app/data-db/dev.db) используем как есть —
# так база живёт на persistent volume и переживает перезапуск контейнера.
DB_FILE="${DATABASE_URL#file:}"

if [ "$DB_FILE" = "$DATABASE_URL" ]; then
  echo "[boviid] DATABASE_URL не указывает на SQLite — автосидинг пропущен."
  echo "[boviid] Примените миграции и импорт вручную (см. README, раздел про PostgreSQL)."
  exec "$@"
fi

case "$DB_FILE" in
  /*) DB_PATH="$DB_FILE" ;;
  *) DB_PATH="prisma/${DB_FILE#./}" ;;
esac

mkdir -p "$(dirname "$DB_PATH")"

# В образе уже лежит готовая витрина (Dockerfile: migrate deploy + import).
# Копируем её на диск, если путь отличается (например, persistent volume).
BAKED_DB="prisma/dev.db"
if [ "$DB_PATH" != "$BAKED_DB" ] && [ ! -s "$DB_PATH" ] && [ -s "$BAKED_DB" ]; then
  echo "[boviid] Копирую подготовленную базу в $DB_PATH"
  cp "$BAKED_DB" "$DB_PATH"
fi

# Страховка: если базы нет совсем (образ собран без данных), собираем её здесь.
if [ "${SEED_ON_START:-true}" = "true" ] && [ ! -s "$DB_PATH" ]; then
  echo "[boviid] База не найдена. Применяю миграции и импортирую Excel (≈2 минуты)..."
  npx prisma migrate deploy
  npm run import
fi

# Демо-пользователи создаются всегда: пароль приходит только из окружения,
# в образ он не попадает. Скрипт идемпотентен — существующих не трогает.
if [ -n "$SEED_ADMIN_PASSWORD" ]; then
  npm run seed:users
else
  echo "[boviid] SEED_ADMIN_PASSWORD не задан — демо-пользователи не созданы."
fi

exec "$@"
