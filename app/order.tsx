"use client";
import { OrderTime } from "./order-time";
import { Choice } from "./choice";
import { useState, useRef } from "react";
import {
  ApiError,
  cents,
  canSchedule,
  local,
  date,
  money,
  method,
  payment,
  request,
  status,
  type S,
  type Home,
  type Profile,
} from "./core";
import { Form, Options, useRead, Parts, Pager } from "./ui";
const fields = {
  city: "Город",
  street: "Улица",
  house: "Дом",
  apartment: "Квартира",
  entrance: "Подъезд",
  floor: "Этаж",
  intercom: "Домофон",
};
export function Address({ data }: { data?: Record<string, unknown> | null }) {
  return (
    <div className="fields">
      {Object.entries(fields).map(([k, t]) => (
        <label key={k}>
          {t}
          <input
            name={k}
            required={["street", "house", "city"].includes(k)}
            defaultValue={String(data?.[k] ?? (k === "city" ? "Тюмень" : ""))}
          />
        </label>
      ))}
    </div>
  );
}
export function address(v: Record<string, string>) {
  return Object.fromEntries(
    Object.keys(fields)
      .filter((k) => v[k])
      .map((k) => [k, v[k]]),
  ) as S["AddressRequest"];
}
export function Tariff({ home }: { home: Home }) {
  const [key, set] = useState("");
  return (
    <>
      <label>
        Тариф доставки
        <Choice name="tariff" required onChange={(e) => set(e.target.value)}>
          <option value="">Выберите тариф</option>
          {Object.entries(home.conditions.tariffs).map(([k, v]) => (
            <option key={k} value={k}>
              {k} · {money(v)}
            </option>
          ))}
          <option value="custom">Другой</option>
        </Choice>
      </label>
      {key === "custom" && (
        <label>
          Сумма доставки
          <input
            type="number"
            step=".01"
            min=".01"
            name="custom_fee"
            required
          />
        </label>
      )}
    </>
  );
}
export function fee(v: Record<string, string>) {
  return v.custom_fee
    ? { custom_fee: v.custom_fee }
    : v.tariff
      ? { tariff: v.tariff }
      : {};
}
type Staff = S["StaffOrderResponse"];
export function Checkout({
  home,
  profile,
  total,
  staff = false,
  order,
  done,
}: {
  home: Home;
  profile?: Profile;
  total?: string;
  staff?: boolean;
  order?: Staff;
  done: (id: string, body?: S["EditOrderRequest"]) => Promise<void>;
}) {
  const c = home.conditions;
  const [offset, page] = useState(0);
  const [mode, setMode] = useState(
      order?.method || (c.delivery ? "delivery" : "pickup"),
    ),
    [pay, setPay] = useState(order?.payment || c.payments[0]),
    [exact, setExact] = useState(!order?.cash),
    [saved, save] = useState(""),
    [quote, show] = useState<S["OrderQuoteResponse"]>(),
    [q, search] = useState(""),
    [items, change] = useState(
      order?.items.map((i) => ({
        id: i.product,
        name: i.name,
        quantity: i.quantity,
      })) || [],
    );
  const addr = useRead<S["AddressResponse"][]>(
    profile && !staff ? "/addresses" : "",
  );
  const query = q.trim();
  const menu = useRead<S["StaffPageResponse"]>(
    staff
      ? "/staff/products?limit=100&offset=" +
          offset +
          (query ? "&q=" + encodeURIComponent(query) : "")
      : "",
  );
  const delivery = mode === "delivery",
    min = delivery ? c.minimum : c.pickup_minimum;
  const pending = useRef<{ key: string; body: S["CreateOrderRequest"] }>(null);
  const [lost, lock] = useState(false),
    [sent, finish] = useState(false);
  function addDish(dish: S["StaffPageResponse"]["items"][number]) {
    if (!dish.is_active) return;
    change((current) =>
      current.some((item) => item.id === dish.id)
        ? current
        : [...current, { id: dish.id, name: dish.name, quantity: 1 }],
    );
    show(undefined);
  }
  async function send() {
    const p = pending.current!;
    try {
      const r = await request<S["OrderResponse"]>(
        staff ? "/staff/orders" : "/orders",
        "POST",
        p.body,
        p.key,
      );
      pending.current = null;
      finish(true);
      await done(r.id);
    } catch (e) {
      if (e instanceof ApiError && e.code < 500 && e.code !== 429) {
        pending.current = null;
        lock(false);
      } else lock(true);
      throw e;
    }
  }
  if (sent) return <p role="status">Заказ создан</p>;
  if (lost)
    return (
      <Form label="Проверить и повторить" submit={send}>
        <p>
          Ответ не получен. Повторим исходный запрос без дублирования заказа.
        </p>
      </Form>
    );
  if (!order && (c.closed || (!c.delivery && !c.pickup)))
    return <p>Приём заказов закрыт. {c.announcement}</p>;
  return (
    <Form
      label={
        order
          ? "Сохранить изменения"
          : staff
            ? "Создать заказ"
            : "Оформить заказ"
      }
      disabled={!!total && cents(total) < cents(min)}
      submit={async (v, button) => {
        if (!v.desired && c.preorder_only)
          return "Выберите дату и время получения";
        if (v.desired && !canSchedule(c, v.desired, Date.now()))
          return "Это время уже недоступно. Выберите другое время получения";
        if (v.cash && total && cents(v.cash) < cents(total))
          return "Укажите сумму не меньше стоимости блюд";
        const body: S["CreateOrderRequest"] = {
          name: v.name,
          phone: v.phone,
          method: v.method as S["FulfillmentMethod"],
          payment: v.payment as S["PaymentMethod"],
          exact: pay === "cash" && exact,
          consent: !!v.consent,
          desired: v.desired ? v.desired + ":00+05:00" : null,
          kitchen_note: v.kitchen_note || null,
          ...(v.cash ? { cash: v.cash } : {}),
          ...(delivery
            ? {
                courier_note: v.courier_note || null,
                ...(saved ? { address_id: saved } : { address: address(v) }),
              }
            : {}),
        };
        const phone = {
          ...body,
          items: items.map(({ id, quantity }) => ({ id, quantity })),
        };
        if (staff && !items.length) return "Добавьте блюда";
        if (order)
          return done(order.id, {
            version: order.version,
            order: phone,
            reason: v.reason,
            agreed: true,
            ...fee(v),
          });
        if (button === "preview") {
          show(
            await request(
              "/staff/orders?preview=true",
              "POST",
              phone,
              crypto.randomUUID(),
            ),
          );
          return;
        }
        pending.current = {
          key: crypto.randomUUID(),
          body: staff ? phone : body,
        };
        await send();
      }}
    >
      <div onChange={() => show(undefined)} className="stack">
        {staff && (
          <>
            <label>
              Найти блюдо
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  page(0);
                  search(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing)
                    e.preventDefault();
                }}
              />
            </label>
            {menu.feedback}
            {query ? (
              menu.data?.items.length ? (
                <ul className="dish-results" aria-label="Результаты поиска">
                  {menu.data.items.map((dish) => {
                    const added = items.some((item) => item.id === dish.id);
                    return (
                      <li key={dish.id}>
                        <button
                          type="button"
                          disabled={added || !dish.is_active}
                          onClick={() => addDish(dish)}
                        >
                          <span>{dish.name}</span>
                          <span>
                            {added
                              ? "В заказе"
                              : dish.is_active
                                ? money(dish.price)
                                : "Нет в наличии"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : menu.data ? (
                <p role="status">Блюда не найдены</p>
              ) : null
            ) : (
              <Choice
                aria-label="Добавить блюдо"
                value=""
                onChange={(e) => {
                  const dish = menu.data?.items.find(
                    (item) => item.id === e.target.value,
                  );
                  if (dish) addDish(dish);
                }}
              >
                <option value="">Добавить блюдо</option>
                {menu.data?.items.map((dish) => (
                  <option
                    key={dish.id}
                    value={dish.id}
                    disabled={
                      !dish.is_active ||
                      items.some((item) => item.id === dish.id)
                    }
                  >
                    {dish.name} · {money(dish.price)}
                  </option>
                ))}
              </Choice>
            )}
            <Pager
              change={page}
              offset={offset}
              total={menu.data?.total || 0}
              limit={100}
            />
            {items.map((i) => (
              <div className="bar" key={i.id}>
                {i.name}
                <input
                  aria-label="Количество"
                  type="number"
                  min="1"
                  max="999"
                  required
                  value={i.quantity || ""}
                  onChange={(e) =>
                    change(
                      items.map((j) =>
                        i === j ? { ...j, quantity: +e.target.value } : j,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => {
                    change(items.filter((j) => j !== i));
                    show(undefined);
                  }}
                >
                  Убрать
                </button>
              </div>
            ))}
          </>
        )}
        <label>
          Имя
          <input
            name="name"
            autoComplete="name"
            required
            defaultValue={order?.name || profile?.first_name}
          />
        </label>
        <label>
          Телефон
          <input
            type="tel"
            name="phone"
            autoComplete="tel"
            placeholder="+79001234567"
            pattern="(\+7|7|8)[0-9]{10}"
            required
            defaultValue={order?.phone || profile?.phone || ""}
          />
        </label>
        <label>
          Получение
          <Choice
            name="method"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {(c.delivery || order) && (
              <option value="delivery">Доставка</option>
            )}
            {(c.pickup || order) && <option value="pickup">Самовывоз</option>}
          </Choice>
        </label>
        {delivery ? (
          <>
            {addr.feedback}
            {!!addr.data?.length && (
              <Choice
                aria-label="Адрес"
                value={saved}
                onChange={(e) => save(e.target.value)}
              >
                <option value="">Ввести вручную</option>
                {addr.data.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.data.street}, {a.data.house}{" "}
                    {a.preferred ? "(основной)" : ""}
                  </option>
                ))}
              </Choice>
            )}
            {!saved && <Address data={order?.address} />}
            <label>
              Курьеру
              <input
                name="courier_note"
                defaultValue={order?.courier_note || ""}
              />
            </label>
            {order ? (
              <Tariff home={home} />
            ) : (
              <p>Стоимость доставки уточнит оператор</p>
            )}
          </>
        ) : (
          <p>{c.address}</p>
        )}
        <OrderTime
          conditions={c}
          initial={order?.desired ? local(Date.parse(order.desired)) : ""}
          onChange={() => show(undefined)}
        />
        {home.callback && (
          <small>Ориентир для звонка · {date(home.callback)}</small>
        )}
        <label>
          Пожелания кухне
          <input name="kitchen_note" defaultValue={order?.kitchen_note || ""} />
        </label>
        <label>
          Оплата при получении
          <Choice
            name="payment"
            value={pay}
            onChange={(e) => setPay(e.target.value)}
          >
            {c.payments.map((k) => (
              <option key={k} value={k}>
                {payment[k]}
              </option>
            ))}
          </Choice>
        </label>
        {pay === "cash" && (
          <>
            <label>
              <input
                type="checkbox"
                checked={exact}
                onChange={(e) => setExact(e.target.checked)}
              />{" "}
              Без сдачи
            </label>
            {!exact && (
              <label>
                Сдача с
                <input
                  required
                  name="cash"
                  type="number"
                  step=".01"
                  min={total || "0.01"}
                  defaultValue={order?.cash || ""}
                />
              </label>
            )}
          </>
        )}
        {order && (
          <label>
            Причина
            <input name="reason" required />
          </label>
        )}
        <label>
          <input type="checkbox" name="consent" required />{" "}
          {staff
            ? "Согласовано с покупателем"
            : "Согласен на обработку данных для заказа"}
        </label>
        {c.policy && <small>{c.policy}</small>}
      </div>
      {staff && !order && <button value="preview">Рассчитать</button>}
      {(total || quote) && (
        <strong>Товары · {money(total || quote?.subtotal)}</strong>
      )}
      {!!cents(min) && <small>Минимум для заказа · {money(min)}</small>}
    </Form>
  );
}
export function Tracking({ id }: { id: string }) {
  const { data: x, feedback } = useRead<S["OrderResponse"]>(
    "/orders/" + encodeURIComponent(id),
    0,
    5000,
  );
  return (
    <main className="narrow">
      <a href="/">← Меню</a>
      {feedback}
      {x && (
        <>
          <h1>Заказ №{x.number}</h1>
          <h2>{status[x.status] || x.status}</h2>
          <p>
            {method[x.method as keyof typeof method]} · {date(x.desired)}
          </p>
          <Parts items={x.items} />
          {x.items.map((i) => (
            <small key={i.product}>
              {i.name} · {money(i.price)} × {i.quantity}
            </small>
          ))}
          <p>
            Товары {money(x.subtotal)} · Доставка {money(x.fee)}
          </p>
          <h2>{x.total ? money(x.total) : "Доставку уточнит оператор"}</h2>
          <p>{payment[(x.actual || x.payment) as keyof typeof payment]}</p>
          <p>{x.pickup_point}</p>
          {x.callback && x.status === "pending" && (
            <p>Звонок · {date(x.callback)}</p>
          )}
          <p>{x.notice}</p>
          <a href={"tel:" + x.restaurant_phone}>{x.restaurant_phone}</a>
        </>
      )}
    </main>
  );
}
