import type { components } from "../schema";
export type S = components["schemas"];
export type Product = S["ProductCardResponse"];
export type Profile = S["UserProfileResponse"];
export type Home = S["HomeResponse"];
export type Conditions = Home["conditions"];
export const status: Record<string, string> = {
  pending: "Ожидает звонка",
  confirmed: "Согласован",
  cooking: "Готовится",
  ready: "Готов",
  delivering: "В пути",
  completed: "Завершён",
  cancelled: "Отменён",
};
export const payment = {
  cash: "Наличные",
  terminal: "Терминал",
  transfer: "Перевод",
};
export const method = { delivery: "Доставка", pickup: "Самовывоз" };
export const roles: Record<string, string> = {
  CUSTOMER: "Покупатель",
  OPERATOR: "Оператор",
  CHEF: "Повар",
  COURIER: "Курьер",
  ADMIN: "Администратор",
};
export const date = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString("ru-RU", {
        timeZone: "Asia/Yekaterinburg",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Как можно скорее";
export const local = (v = Date.now()) =>
  new Date(v + 18000000).toISOString().slice(0, 16);
export function cents(v: string) {
  const [a, b = ""] = v.split(".");
  return BigInt(a) * 100n + BigInt(b.padEnd(2, "0").slice(0, 2));
}
export function money(v?: string | null) {
  return v == null
    ? "Уточняется"
    : v.replace(/\.00$/, "").replace(".", ",") + " ₽";
}
export function hours(c: Conditions, d: string) {
  return d in c.exceptions
    ? c.exceptions[d]
    : c.hours[(new Date(d).getUTCDay() + 6) % 7];
}
const dayMs = 86400000;
export function canSchedule(c: Conditions, value: string, now: number) {
  const [day, time] = value.split("T");
  const pair = hours(c, day);
  const at = Date.parse(value + ":00+05:00");
  return (
    !c.closed &&
    !!pair &&
    time >= pair[0] &&
    time < pair[1] &&
    at >= now &&
    at <= now + c.horizon * dayMs
  );
}

export function schedule(c: Conditions, now: number, selected = "") {
  const days: { day: string; times: string[] }[] = [];
  if (c.closed) return days;
  for (let i = 0; i <= c.horizon; i++) {
    const day = local(now + i * dayMs).slice(0, 10);
    const pair = hours(c, day);
    if (!pair) continue;
    const opening = Date.parse(day + "T" + pair[0] + "+05:00");
    const closing = Date.parse(day + "T" + pair[1] + "+05:00");
    const times = [];
    const step = 15 * 60000;
    // Keep an off-grid opening time and an existing order's exact minute.
    if (opening >= now && opening <= now + c.horizon * dayMs && opening % step)
      times.push(pair[0]);
    for (
      let t = Math.ceil(Math.max(now, opening) / step) * step;
      t < closing && t <= now + c.horizon * dayMs;
      t += step
    )
      times.push(local(t).slice(11));
    if (
      selected.startsWith(day + "T") &&
      canSchedule(c, selected, now) &&
      !times.includes(selected.slice(11))
    ) {
      times.push(selected.slice(11));
      times.sort();
    }
    if (times.length) days.push({ day, times });
  }
  return days;
}
export const messages: Record<string, string> = {
  stale_version: "Заказ изменён. Проверьте обновлённые данные.",
  last_admin: "Нельзя отключить последнего администратора",
  outside_hours: "Выберите время в пределах графика",
  outside_horizon: "Выберите другую дату",
  password_policy: "Пароль не соответствует требованиям",
  idempotency_conflict: "Заказ с этим ключом уже был отправлен",
  401: "Войдите в аккаунт",
  403: "Недостаточно прав",
  404: "Не найдено",
  422: "Проверьте поля формы",
  429: "Слишком много запросов. Повторите позже",
  503: "Сервис временно недоступен",
};
export class ApiError extends Error {
  code: number;
  detail: string;
  constructor(code: number, detail: string, message: string) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}
export async function request<T = void>(
  path: string,
  method = "GET",
  body?: unknown,
  key?: string,
): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch("/api/v1" + path, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: {
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.text();
  let json;
  try {
    json = data ? JSON.parse(data) : undefined;
  } catch {
    throw Error("Нет ответа сервера. Повторите попытку");
  }
  if (!r.ok) {
    const d = json?.detail;
    if (
      [401, 403].includes(r.status) &&
      /^\/(staff|admin|me|events)/.test(path)
    )
      window.dispatchEvent(new Event("session-check"));
    throw new ApiError(
      r.status,
      d,
      [
        messages[d] || messages[r.status] || "Ошибка запроса",
        Array.isArray(d)
          ? d.map((x) => x.loc.join(".") + " " + x.type).join(", ")
          : messages[d]
            ? ""
            : d,
        json?.violations?.join(", "),
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  return json;
}
export function error(e: unknown) {
  return e instanceof TypeError || e instanceof DOMException
    ? "Нет связи. Повторите попытку"
    : e instanceof Error
      ? e.message
      : "Повторите попытку";
}
