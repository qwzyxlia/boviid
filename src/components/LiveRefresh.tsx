"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * «Живая» лента без WebSocket-сервера.
 *
 * Платформа работает на server actions: после собственной мутации Next сам
 * перерисовывает затронутые маршруты. Чтобы видеть изменения коллег, страница
 * периодически вызывает router.refresh() — серверные компоненты перечитывают
 * БД и отдают свежий HTML, не сбрасывая клиентское состояние формы.
 *
 * Обновление приостанавливается, когда вкладка скрыта: это экономит запросы
 * и не создаёт фоновую нагрузку на БД в коровнике.
 */
export function LiveRefresh({
  intervalMs = 15000,
  label = "live",
}: {
  intervalMs?: number;
  label?: string;
}) {
  const router = useRouter();
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setLastSync(new Date());

    const tick = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      setLastSync(new Date());
    };

    const timer = window.setInterval(tick, intervalMs);
    const onVisibility = () => setPaused(document.visibilityState !== "visible");

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router, intervalMs]);

  const time = lastSync?.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[10px] font-semibold text-muted"
      title={`Автообновление каждые ${Math.round(intervalMs / 1000)} с. ${paused ? "Пауза: вкладка неактивна." : ""}`}
    >
      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-60" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-500" />
      </span>
      {label}
      {time ? ` · ${time}` : ""}
    </span>
  );
}
