"use client";
import { Choice } from "./choice";
import { useState, useEffect } from "react";
import {
  date,
  local,
  method,
  money,
  payment,
  status,
  request,
  error,
  type Profile,
  type S,
  type Home,
} from "./core";
import { Checkout, Tariff, fee } from "./order";
import { Dialog, Form, Parts, Options, Pager, useRead } from "./ui";
import { useLive, Settings, screens, type Pref } from "./live";
import { Products } from "./admin";
import { WorkTop } from "./staff";
type Ticket = S["QueueResponse"]["items"][number];
const actions: Record<string, string> = {
  claim: "Взять",
  release: "Освободить",
  missed: "Не дозвонился",
  confirm: "Согласовать",
  cook: "Начать готовить",
  ready: "Готово",
  dispatch: "Везу",
  complete: "Завершить",
  issue: "Выдать",
  cancel: "Отменить",
  edit: "Изменить",
};
const groups: Record<string, string> = {
  active: "Активные",
  new: "Новые",
  claimed: "Взятые",
  missed: "Недозвоны",
  preorders: "Предзаказы",
  pickup: "Самовывоз",
  waiting: "Ожидают",
  mine: "Мои",
  today: "Сегодня",
  history: "История",
};
const names: Record<string, string> = {
  status: "Статус",
  number: "Номер",
  phone: "Телефон",
  source: "Источник",
  actual: "Оплата",
  method: "Получение",
  sort: "Порядок",
  date_by: "Дата по",
  start: "С",
  end: "По",
  limit: "На странице",
};
const variants: Record<string, Record<string, string>> = {
  status,
  method,
  payment,
  actual: payment,
  source: { site: "Сайт", phone: "Телефон" },
  sort: {
    recent: "Сначала новые",
    updated: "Обновление",
    due: "К сроку",
    oldest: "Сначала старые",
    number: "Номер",
  },
  date_by: {
    created: "Создание",
    updated_at: "Обновление",
    completed: "Завершение",
    cancelled: "Отмена",
  },
  limit: { 12: "12", 24: "24", 50: "50", 100: "100" },
};
export default function Work({
  profile,
  pref: initial,
  home,
}: {
  profile: Profile;
  pref: Pref;
  home: Home;
}) {
  const [pref, save] = useState(initial),
    [screen, switchTo] = useState(pref.workspace),
    [group, choose] = useState("active"),
    [params, filter] = useState(""),
    [offset, page] = useState(0),
    [tick, refresh] = useState(0),
    [modal, open] = useState(""),
    [target, focus] = useState<Ticket>(),
    [busy, wait] = useState(false),
    [selected, select] = useState<S["DispatchOrderRequest"][]>([]),
    [msg, say] = useState("");
  const update = () => refresh((t) => t + 1);
  const live = useLive(profile.id, pref, update);
  const kitchen = screen === "kitchen",
    delivery = screen === "delivery";
  const limit = Number(new URLSearchParams(params).get("limit")) || 24;
  const url =
    "/staff/queues/" +
    screen +
    "?group=" +
    group +
    "&offset=" +
    offset +
    "&" +
    (params || "sort=" + (kitchen ? "due" : "oldest"));
  const { data: fresh, feedback } = useRead<S["QueueResponse"]>(
    url,
    tick,
    30000,
  );
  const [held, hold] = useState<typeof fresh>();
  useEffect(() => {
    const release = () => hold(undefined);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", release);
    };
  }, []);
  const data = held || fresh;
  const detail = useRead<S["StaffOrderResponse"]>(
    target && !kitchen ? "/staff/orders/" + target.id : "",
    tick,
  );
  const x = detail.data;
  const [now, clock] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => clock(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  function close() {
    open("");
    focus(undefined);
  }
  function reset() {
    page(0);
    select([]);
  }
  async function run(t: Ticket, a: string, body: object = {}) {
    if (busy) return;
    if (target && a === modal && t.version !== target.version) {
      say("Подтвердите проверку версии");
      return;
    }
    wait(true);
    say("");
    try {
      await request("/staff/orders/" + t.id + "/" + a, "POST", {
        ...body,
        version: t.version,
      });
      close();
    } catch (e) {
      say(error(e));
    } finally {
      wait(false);
      update();
    }
  }
  function buttons(t: Ticket) {
    return (
      <div className="bar">
        {t.actions
          .filter(
            (a) => actions[a] && (!kitchen || ["cook", "ready"].includes(a)),
          )
          .map((a) => (
            <button
              key={a}
              disabled={busy}
              className={
                [
                  "claim",
                  "cook",
                  "ready",
                  "confirm",
                  "issue",
                  "dispatch",
                  "complete",
                ].includes(a)
                  ? "primary"
                  : ""
              }
              onClick={() => {
                if (
                  ["confirm", "complete", "issue", "cancel", "edit"].includes(a)
                ) {
                  focus(t);
                  open(a);
                  say("");
                } else run(t, a);
              }}
            >
              {actions[a]}
            </button>
          ))}
      </div>
    );
  }
  async function bulk() {
    wait(true);
    try {
      const results = await request<
        (S["DispatchSuccessResponse"] | S["DispatchErrorResponse"])[]
      >("/staff/dispatch", "POST", selected);
      say(
        results
          .map(
            (r) =>
              "№" +
              (data?.items.find((i) => i.id === r.id)?.number || r.id) +
              " · " +
              ("error" in r ? r.error : "Назначен"),
          )
          .join(", "),
      );
      select([]);
    } catch (e) {
      say(error(e));
    } finally {
      wait(false);
      update();
    }
  }
  const alert = msg && <p role="alert">{msg}</p>;
  return (
    <main className="work">
      <WorkTop profile={profile} />
      <h1 className="sr">{screens[screen]}</h1>
      <div className="bar">
        {(Object.keys(screens) as Pref["workspace"][]).map((k) => (
          <button
            key={k}
            aria-pressed={screen === k}
            onClick={() => {
              switchTo(k);
              choose("active");
              filter("");
              reset();
              say("");
            }}
          >
            {screens[k]}{" "}
            {live.counts[
              k === "operator"
                ? "new"
                : k === "kitchen"
                  ? "confirmed"
                  : "ready_delivery"
            ] || 0}
          </button>
        ))}
        <button onClick={() => open("stop")}>Стоп-лист</button>
        {screen === "operator" && (
          <button onClick={() => open("phone")}>Заказ по телефону</button>
        )}
      </div>
      <Settings pref={pref} save={save} live={live} />
      <div className="bar">
        {(kitchen
          ? ["active", "waiting", "preorders", "pickup"]
          : delivery
            ? ["active", "mine", "preorders", "today"]
            : [
                "active",
                "new",
                "claimed",
                "missed",
                "preorders",
                "pickup",
                "history",
                "today",
              ]
        ).map((k) => (
          <button
            key={k}
            aria-pressed={k === group}
            onClick={() => {
              choose(k);
              reset();
            }}
          >
            {groups[k]} {!kitchen && !delivery && live.counts[k]}
          </button>
        ))}
      </div>
      <details key={screen}>
        <summary>Фильтры и сортировка</summary>
        <Form
          label="Применить"
          submit={async (v) => {
            filter(
              new URLSearchParams(
                Object.entries(v).filter(([, s]) => s),
              ).toString(),
            );
            reset();
          }}
        >
          <div className="fields">
            {Object.entries(names)
              .filter(([k]) => !kitchen || k !== "phone")
              .map(([k, t]) => (
                <label key={k}>
                  {t}
                  {variants[k] ? (
                    <Choice
                      name={k}
                      defaultValue={
                        k === "sort" ? (kitchen ? "due" : "oldest") : ""
                      }
                    >
                      <option value="">По умолчанию</option>
                      <Options values={variants[k]} />
                    </Choice>
                  ) : (
                    <input
                      name={k}
                      type={
                        ["start", "end"].includes(k)
                          ? "date"
                          : k === "number"
                            ? "number"
                            : "tel"
                      }
                    />
                  )}
                </label>
              ))}
          </div>
          <button
            type="reset"
            onClick={() => {
              filter("");
              reset();
            }}
          >
            Сбросить
          </button>
        </Form>
      </details>
      {feedback}
      {!modal && alert}
      {delivery && data && (
        <div className="bar">
          Наличные · ожидается {money(data.expected_cash)} · получено{" "}
          {money(data.received_cash)}{" "}
          <button disabled={!selected.length || busy} onClick={bulk}>
            Назначить себе ({selected.length})
          </button>
        </div>
      )}
      {data && (
        <>
          <div className="bar">
            <b>Заказов · {data.total}</b>
            {Object.entries(data.counts).map(([k, v]) => (
              <small key={k}>
                {status[k] || k} {String(v)}
              </small>
            ))}
          </div>
          <div className={kitchen ? "kitchen" : "stack"}>
            {data.items.map((t) => (
              <article
                onPointerDown={() => hold(fresh)}
                key={t.id}
                className={
                  "ticket " + (live.marked.includes(t.id) ? "fresh" : "")
                }
              >
                <div>
                  <h2>
                    №{t.number} · {status[t.status]}
                  </h2>
                  <b>
                    {method[t.method as keyof typeof method]} ·{" "}
                    {t.preorder ? "Предзаказ " : ""}
                    {date(t.desired)}
                  </b>
                  <small>
                    {date(t.created)}{" "}
                    {t.status === "pending" &&
                      " · ждёт " +
                        Math.max(
                          0,
                          Math.floor((now - Date.parse(t.created)) / 60000),
                        ) +
                        " мин"}
                  </small>
                  {"attempts" in t && (
                    <small>
                      {t.source === "site" ? "Сайт" : "Телефон"} · Попыток{" "}
                      {t.attempts} {t.operator && " · Назначен"}{" "}
                      {t.actual && payment[t.actual as keyof typeof payment]}
                    </small>
                  )}
                </div>
                <div>
                  {"items" in t && <Parts items={t.items} />}
                  {"kitchen_note" in t && t.kitchen_note && (
                    <p>Кухне · {t.kitchen_note}</p>
                  )}
                  {!kitchen && "phone" in t && (
                    <>
                      <a href={"tel:" + t.phone}>
                        {t.name} · {t.phone}
                      </a>
                      <p>
                        {Object.values(t.address || {})
                          .filter(Boolean)
                          .join(", ")}{" "}
                        {t.route && /^https?:/.test(t.route) && (
                          <a href={t.route} target="_blank" rel="noreferrer">
                            Маршрут ↗
                          </a>
                        )}
                      </p>
                      {t.courier_note}
                      <p>
                        {payment[t.payment as keyof typeof payment]} ·{" "}
                        {money(t.total || t.subtotal)}{" "}
                        {t.cash &&
                          "с " + money(t.cash) + " · сдача " + money(t.change)}
                      </p>
                    </>
                  )}
                </div>
                <div>
                  {delivery && t.actions.includes("dispatch") && (
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.some((i) => i.id === t.id)}
                        disabled={
                          selected.length >= 20 &&
                          !selected.some((i) => i.id === t.id)
                        }
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...selected, { id: t.id, version: t.version }]
                              : selected.filter((i) => i.id !== t.id),
                          )
                        }
                      />{" "}
                      Выбрать
                    </label>
                  )}
                  {buttons(t)}
                  {!kitchen && (
                    <button
                      onClick={() => {
                        focus(t);
                        open("view");
                        say("");
                      }}
                    >
                      Состав и история
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!data.items.length && <p>В этой очереди пока нет заказов</p>}
          <Pager
            offset={offset}
            total={data.total}
            limit={limit}
            change={(n) => {
              page(n);
              select([]);
            }}
          />
        </>
      )}
      {modal && (
        <Dialog
          close={close}
          title={
            actions[modal] ||
            (
              {
                view: "Карточка",
                phone: "Заказ по телефону",
                stop: "Стоп-лист",
              } as Record<string, string>
            )[modal]
          }
        >
          {alert}
          {modal === "stop" ? (
            <Products admin={false} />
          ) : modal === "phone" ? (
            <Checkout
              staff
              home={home}
              done={async () => {
                close();
                update();
              }}
            />
          ) : (
            <>
              {detail.feedback}
              {x && target && (
                <>
                  <h2>
                    №{x.number} · {status[x.status]}
                  </h2>
                  <Parts items={x.items} />
                  <p>
                    {x.name} · {x.phone} · {money(x.subtotal)} за блюда
                  </p>
                  <p>
                    {x.kitchen_note} {x.courier_note}
                  </p>
                  {x.version !== target.version && modal !== "view" && (
                    <button onClick={() => focus(x)}>
                      Заказ изменился. Проверить новую версию
                    </button>
                  )}
                  {modal === "view" ? (
                    <>
                      {buttons(x)}
                      {x.history.map((h, i) => (
                        <details key={i}>
                          <summary>
                            {date(String(h.at))} ·{" "}
                            {actions[String(h.action)] || String(h.action)} ·{" "}
                            {String(h.author_role)}
                          </summary>
                          <pre>{JSON.stringify(h, null, 2)}</pre>
                        </details>
                      ))}
                    </>
                  ) : !x.actions.includes(modal) ? (
                    <p>Действие больше недоступно</p>
                  ) : modal === "edit" ? (
                    <Checkout
                      staff
                      order={x}
                      home={home}
                      done={async (_, body) => run(x, modal, body)}
                    />
                  ) : (
                    <Form
                      label={actions[modal]}
                      disabled={busy || target.version !== x.version}
                      submit={async (v) =>
                        run(
                          x,
                          modal,
                          modal === "cancel"
                            ? { reason: v.reason }
                            : modal === "confirm"
                              ? {
                                  agreed: true,
                                  ...fee(v),
                                  ...(v.reason ? { reason: v.reason } : {}),
                                  ...(v.receive_at
                                    ? { receive_at: v.receive_at + ":00+05:00" }
                                    : v.asap
                                      ? { as_soon_as_possible: true }
                                      : {}),
                                }
                              : { actual: v.actual, paid: true },
                        )
                      }
                    >
                      {modal === "cancel" ? (
                        <label>
                          Причина отмены
                          <input name="reason" required />
                        </label>
                      ) : modal === "confirm" ? (
                        <>
                          {x.method === "delivery" && (
                            <>
                              <Tariff home={home} />
                              <label>
                                Причина нестандартного тарифа
                                <input name="reason" />
                              </label>
                            </>
                          )}
                          <p>{date(x.desired)}</p>
                          <label>
                            Новое время (Тюмень)
                            <input
                              name="receive_at"
                              type="datetime-local"
                              min={local()}
                            />
                          </label>
                          <label>
                            <input type="checkbox" name="asap" /> Как можно
                            скорее, если время не указано
                          </label>
                          <label>
                            <input type="checkbox" required /> Согласовано с
                            покупателем
                          </label>
                        </>
                      ) : (
                        <>
                          <h2>К оплате {money(x.total)}</h2>
                          <label>
                            Фактическая оплата
                            <Choice name="actual" defaultValue={x.payment}>
                              <Options
                                values={Object.fromEntries(
                                  home.conditions.payments
                                    .concat([x.payment as keyof typeof payment])
                                    .map((k) => [k, payment[k]]),
                                )}
                              />
                            </Choice>
                          </label>
                          <label>
                            <input type="checkbox" required /> Оплата получена
                          </label>
                        </>
                      )}
                    </Form>
                  )}
                </>
              )}
            </>
          )}
        </Dialog>
      )}
    </main>
  );
}
