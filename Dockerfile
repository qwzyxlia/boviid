# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# BoviID: Next.js 15 + Prisma + SQLite.
# База запекается в образ на этапе сборки: на free-плане Render диск эфемерный,
# и импорт Excel при каждом холодном старте занимал бы 1,5–2 минуты.
# Секреты в образ не попадают — пользователи создаются при старте контейнера.
# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Prisma нужен openssl для query-engine.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
# --ignore-scripts: postinstall запускает `prisma generate`, а schema.prisma
# ещё не скопирована. Генерируем клиент ниже, после COPY . .
RUN npm ci --ignore-scripts

COPY . .

# Эти значения действуют только на время сборки: все страницы динамические и
# на этапе build в базу не ходят. Настоящие секреты задаёт платформа.
ENV DATABASE_URL="file:./dev.db"
ENV SESSION_SECRET="build-time-placeholder-not-used-at-runtime"

RUN npx prisma generate && npm run build

# Готовая витрина внутри образа: миграции + импорт Excel (≈1,5 минуты на сборке,
# зато холодный старт контейнера занимает секунды).
RUN npx prisma migrate deploy && npm run import

# ---------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3100

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src ./src
COPY --from=builder /app/data ./data
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.mjs ./next.config.mjs
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/postcss.config.cjs ./postcss.config.cjs
COPY --from=builder /app/tailwind.config.cjs ./tailwind.config.cjs
COPY --from=builder /app/next-env.d.ts ./next-env.d.ts
COPY --from=builder /app/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh

EXPOSE 3100
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["npm", "start"]
