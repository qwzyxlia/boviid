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

if [ "${SEED_ON_START:-true}" = "true" ] && [ ! -s "$DB_PATH" ]; then
  echo "[boviid] База не найдена. Применяю миграции и импортирую Excel (≈30 секунд)..."
  npx prisma migrate deploy
  npm run import
  npm run seed:users
  echo "[boviid] Импорт завершён: $DB_PATH"
fi

exec "$@"
