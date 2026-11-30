/**
 * Начальные состояния форм. Файлы с директивой "use server" могут экспортировать
 * только async-функции, поэтому константы живут отдельно.
 */
export const EMPTY_EVENT_STATE = { ok: false, message: "" } as const;

export const EMPTY_AUTH_STATE = { ok: false, message: "" } as const;
