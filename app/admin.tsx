"use client";
import { Choice } from "./choice";
import { useState } from "react";
import {
  type S,
  type Home,
  type Conditions,
  type Profile,
  local,
  date,
  money,
  request,
  error,
} from "./core";
import { Photo, Options, Dialog, Form, Pager, useRead } from "./ui";
import { WorkTop } from "./staff";
type Product = S["StaffProductResponse"];
type Content = S["ContentResponse"];
const kinds = {
  category: "Категория",
  collection: "Подборка",
  banner: "Баннер",
  page: "Страница",
  promotion: "Акция",
  announcement: "Объявление",
};
const flags = {
  new: "Новинка",
  spicy: "Острое",
  standalone: "Продавать отдельно",
  archived: "Архив",
  published: "Опубликовать",
  enabled: "Включить",
  upsell: "Предлагать в корзине",
  closed: "Закрыть приём",
  delivery: "Доставка",
  pickup: "Самовывоз",
  preorder_only: "Только предзаказ",
};
function Flag({
  name,
  checked,
  disabled,
}: {
  name: keyof typeof flags;
  checked?: boolean;
  disabled?: boolean;
}) {
  return (
    <label>
      <input
        type="checkbox"
        name={name}
        defaultChecked={checked}
        disabled={disabled}
      />
      {flags[name]}
    </label>
  );
}
function Upload({
  id,
  content,
  initial,
  complete,
}: {
  id: string;
  content: boolean;
  initial?: string | null;
  complete: (src: string) => void;
}) {
  const [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [src, set] = useState(initial);
  async function upload(file?: File) {
    wait(true);
    try {
      if (file) {
        if (file.size > 5 * 1024 * 1024)
          throw Error("Максимальный размер 5 МиБ");
        const data = new FormData();
        data.append("file", file);
        await request(
          "/admin/" + (content ? "content" : "products") + "/" + id + "/photo",
          "PUT",
          data,
        );
      }
      say("Фото обрабатывается…");
      for (let n = 0; n < 12; n++) {
        await new Promise((r) => setTimeout(r, 1500));
        const photo = content
          ? (await request<Home>("/admin/content")).content.find(
              (x) => x.id === id,
            )?.photo
          : (await request<Product>("/staff/products/" + id)).photo;
        if (photo && photo !== src) {
          set(photo);
          complete(photo);
          say("Фото загружено");
          return;
        }
      }
      say("Пока нет нового фото. Проверьте позже.");
    } catch (e) {
      say(error(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="bar">
      <Photo src={src} alt="Фото" />
      <label>
        Загрузить фото
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
      </label>
      <span role="status">{msg}</span>
      {msg && !busy && <button onClick={() => upload()}>Проверить фото</button>}
    </div>
  );
}
type Part = { id: string; name?: string; quantity: number };
function Composition({
  parts,
  set,
  bundle,
}: {
  parts: Part[];
  set: (items: Part[]) => void;
  bundle: boolean;
}) {
  const [q, search] = useState(""),
    [offset, page] = useState(0);
  const list = useRead<S["StaffPageResponse"]>(
    "/staff/products?offset=" +
      offset +
      (q.trim() ? "&q=" + encodeURIComponent(q.trim()) : ""),
  );
  return (
    <>
      <h3>{bundle ? "Состав набора" : "Порядок товаров"}</h3>
      {parts.map((p, i) => (
        <div className="line" key={p.id}>
          <span>
            {p.name ||
              list.data?.items.find((x) => x.id === p.id)?.name ||
              p.id}
          </span>
          {bundle && (
            <input
              aria-label="Количество"
              required
              type="number"
              min="1"
              value={p.quantity || ""}
              onChange={(e) =>
                set(
                  parts.map((t) =>
                    t === p ? { ...p, quantity: +e.target.value } : t,
                  ),
                )
              }
            />
          )}
          <button
            type="button"
            disabled={!i}
            onClick={() => {
              const copy = [...parts];
              copy.splice(i, 1);
              copy.splice(i - 1, 0, p);
              set(copy);
            }}
          >
            Выше
          </button>
          <button
            type="button"
            onClick={() => set(parts.filter((t) => t !== p))}
          >
            Убрать
          </button>
        </div>
      ))}
      <label>
        Поиск товара
        <input
          value={q}
          onChange={(e) => {
            search(e.target.value);
            page(0);
          }}
        />
      </label>
      {list.feedback}
      <Choice
        aria-label="Добавить товар"
        value=""
        onChange={(e) => {
          const x = list.data?.items.find((t) => t.id === e.target.value);
          if (x) set([...parts, { id: x.id, name: x.name, quantity: 1 }]);
        }}
      >
        <option value="">Добавить товар</option>
        {list.data?.items
          .filter((t) => !bundle || t.kind === "SIMPLE")
          .map((t) => (
            <option
              disabled={parts.some((p) => p.id === t.id)}
              key={t.id}
              value={t.id}
            >
              {t.name}
            </option>
          ))}
      </Choice>
      <Pager offset={offset} total={list.data?.total || 0} change={page} />
    </>
  );
}
function Editor({
  p,
  c,
  content,
  done,
}: {
  p?: Product;
  c?: Content;
  content: boolean;
  done: (id: string) => void;
}) {
  const x = p || c;
  const [photo, set] = useState(x?.photo),
    [parts, change] = useState<Part[]>(
      p?.parts || c?.products?.map((id) => ({ id, quantity: 1 })) || [],
    ),
    [bundle, choose] = useState(p?.kind === "BUNDLE");
  return (
    <>
      {x && (
        <Upload id={x.id} initial={photo} content={content} complete={set} />
      )}
      <Form
        label={x ? "Сохранить" : content ? "Создать блок" : "Создать черновик"}
        submit={async (v) => {
          const body: S["ContentRequest"] | S["ProductRequest"] = content
            ? {
                title: v.name,
                slug: v.slug,
                kind: v.kind as Content["kind"],
                products: parts.map((i) => i.id),
                target: v.target || null,
                body: v.body || null,
                position: +v.position,
                upsell: !!v.upsell,
                enabled: !!v.enabled,
                starts: v.starts ? v.starts + ":00+05:00" : null,
                ends: v.ends ? v.ends + ":00+05:00" : null,
              }
            : {
                name: v.name,
                slug: v.slug,
                kind: bundle ? "BUNDLE" : "SIMPLE",
                parts: bundle
                  ? parts.map(({ id, quantity }) => ({ id, quantity }))
                  : [],
                price: v.price,
                old_price: v.old_price || null,
                ingredients: v.ingredients || null,
                description: v.description || null,
                pieces: +v.pieces || null,
                weight_g: +v.weight_g || null,
                kcal_per_100g: +v.kcal_per_100g || null,
                new: !!v.new,
                spicy: !!v.spicy,
                archived: !!v.archived,
                standalone: !!v.standalone,
                published: !!v.published,
              };
          if (
            v.published &&
            (v.archived || !photo || (bundle && !parts.length))
          )
            return "Проверьте фото, архив и состав";
          const result = await request<{ id: string }>(
            "/admin/" +
              (content ? "content" : "products") +
              (x ? "/" + x.id : ""),
            x ? "PUT" : "POST",
            body,
          );
          done(x ? "" : result.id);
        }}
      >
        <label>
          Название
          <input name="name" required defaultValue={p?.name || c?.title} />
        </label>
        <label>
          Адрес (slug)
          <input name="slug" required defaultValue={x?.slug || ""} />
        </label>
        {content ? (
          <>
            <label>
              Тип
              <Choice name="kind" defaultValue={c?.kind}>
                <Options values={kinds} />
              </Choice>
            </label>
            <label>
              Текст
              <textarea name="body" defaultValue={c?.body || ""} />
            </label>
            <label>
              Ссылка
              <input
                name="target"
                pattern="/(products|sections|pages)/.+"
                defaultValue={c?.target || ""}
              />
            </label>
            <div className="fields">
              <label>
                Позиция
                <input
                  type="number"
                  name="position"
                  defaultValue={c?.position || 0}
                />
              </label>
              {(["starts", "ends"] as const).map((k, i) => (
                <label key={k}>
                  {i ? "До" : "С"} (Тюмень)
                  <input
                    type="datetime-local"
                    name={k}
                    defaultValue={c?.[k] ? local(Date.parse(c[k])) : ""}
                  />
                </label>
              ))}
            </div>
            <Flag name="enabled" checked={c?.enabled ?? true} />
            <Flag name="upsell" checked={c?.upsell} />
          </>
        ) : (
          <>
            <div className="fields">
              {(
                [
                  "price",
                  "old_price",
                  "pieces",
                  "weight_g",
                  "kcal_per_100g",
                ] as const
              ).map((k, i) => (
                <label key={k}>
                  {
                    ["Цена", "Старая цена", "Штук", "Вес, г", "Ккал на 100 г"][
                      i
                    ]
                  }
                  <input
                    name={k}
                    type="number"
                    step={i < 2 ? ".01" : "1"}
                    min="0"
                    required={!i}
                    defaultValue={p?.[k] || ""}
                  />
                </label>
              ))}
            </div>
            <label>
              Состав
              <textarea
                name="ingredients"
                defaultValue={p?.ingredients || ""}
              />
            </label>
            <label>
              Описание
              <textarea
                name="description"
                defaultValue={p?.description || ""}
              />
            </label>
            <div className="bar">
              {(["new", "spicy", "standalone", "archived"] as const).map(
                (k) => (
                  <Flag
                    key={k}
                    name={k}
                    checked={p ? p[k] : k === "standalone"}
                  />
                ),
              )}
              <Flag
                name="published"
                disabled={!photo}
                checked={!!p?.published_at}
              />
            </div>
            {!photo && (
              <p>Для публикации сохраните черновик и загрузите фото.</p>
            )}
            <label>
              <input
                type="checkbox"
                checked={bundle}
                onChange={(e) => choose(e.target.checked)}
              />
              Набор
            </label>
          </>
        )}
        {(content || bundle) && (
          <Composition parts={parts} set={change} bundle={bundle} />
        )}
      </Form>
    </>
  );
}
export function Products({ admin }: { admin: boolean }) {
  const [q, search] = useState(""),
    [offset, page] = useState(0),
    [id, edit] = useState(""),
    [msg, say] = useState("");
  const list = useRead<S["StaffPageResponse"]>(
    "/staff/products?offset=" +
      offset +
      (q.trim() ? "&q=" + encodeURIComponent(q.trim()) : ""),
  );
  const card = useRead<Product>(
    id && id !== "new" ? "/staff/products/" + id : "",
  );
  return (
    <>
      <label>
        Поиск по товарам
        <input
          type="search"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            page(0);
          }}
        />
      </label>
      {admin && <button onClick={() => edit("new")}>Создать товар</button>}
      {list.feedback}
      <p role="status">{msg}</p>
      {list.data?.items.length === 0 && "Нет товаров"}
      {list.data?.items.map((x) => (
        <div className="line" key={x.id}>
          <Photo src={x.photo} alt="" />
          <b>
            {x.name} · {money(x.price)}
          </b>
          {x.archived
            ? "В архиве"
            : x.published_at
              ? "Опубликован"
              : "Черновик"}
          {admin && <button onClick={() => edit(x.id)}>Изменить</button>}
          <Form
            label={x.is_active ? "В стоп-лист" : "Вернуть"}
            submit={async () => {
              const r = await request<S["AvailabilityResponse"]>(
                "/staff/products/" +
                  x.id +
                  "/availability?available=" +
                  !x.is_active,
                "PUT",
              );
              say(
                x.name +
                  (r.available ? " доступен" : " в стоп-листе") +
                  (r.bundles.length
                    ? " · Проверьте наборы " +
                      r.bundles.map((b) => b.name).join(", ")
                    : ""),
              );
              list.reload();
            }}
          >
            {null}
          </Form>
        </div>
      ))}
      <Pager offset={offset} change={page} total={list.data?.total || 0} />
      {admin && id && (
        <Dialog
          title="Товар"
          close={() => {
            edit("");
            list.reload();
          }}
        >
          {card.feedback}
          {(id === "new" || card.data) && (
            <Editor
              key={id}
              p={card.data}
              content={false}
              done={(id) => {
                edit(id);
                list.reload();
              }}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
function Settings({ c, done }: { c: Conditions; done: () => void }) {
  const [preview, set] = useState<Conditions>();
  return (
    <Form
      label={preview ? "Сохранить условия" : "Проверить изменения"}
      submit={async (v) => {
        if (preview) {
          await request("/admin/settings?preview=false", "PUT", preview);
          set(undefined);
          done();
          return "Условия сохранены";
        }
        const body = { ...c, ...v, horizon: +v.horizon };
        for (const k of [
          "closed",
          "delivery",
          "pickup",
          "preorder_only",
        ] as const)
          body[k] = !!v[k];
        for (const k of [
          "hours",
          "exceptions",
          "tariffs",
          "payments",
          "contacts",
        ] as const) {
          try {
            body[k] = JSON.parse(v[k]);
          } catch {
            return "Проверьте формат поля " + k;
          }
        }
        set(await request("/admin/settings?preview=true", "PUT", body));
      }}
    >
      <div onChange={() => set(undefined)} className="stack">
        {(
          [
            "name",
            "phone",
            "address",
            "announcement",
            "policy",
            "minimum",
            "pickup_minimum",
            "horizon",
          ] as const
        ).map((k, i) => (
          <label key={k}>
            {
              [
                "Название",
                "Телефон",
                "Адрес",
                "Объявление",
                "Политика",
                "Минимум доставки",
                "Минимум самовывоза",
                "Дней предзаказа",
              ][i]
            }
            <input name={k} defaultValue={c[k]} required={i !== 3 && i !== 4} />
          </label>
        ))}
        <div className="bar">
          {(["closed", "delivery", "pickup", "preorder_only"] as const).map(
            (k) => (
              <Flag name={k} checked={c[k]} key={k} />
            ),
          )}
        </div>
        {(
          ["hours", "exceptions", "tariffs", "payments", "contacts"] as const
        ).map((k, i) => (
          <label key={k}>
            {
              [
                "График с понедельника, null для выходного",
                "Исключения по датам",
                "Тарифы",
                "Способы оплаты",
                "Контакты",
              ][i]
            }{" "}
            (JSON)
            <textarea required name={k} defaultValue={JSON.stringify(c[k])} />
          </label>
        ))}
      </div>
      {preview && (
        <>
          <h3>Проверено сервером</h3>
          <pre>{JSON.stringify(preview, null, 2)}</pre>
        </>
      )}
    </Form>
  );
}
function ContentTab({ settings }: { settings: boolean }) {
  const [id, edit] = useState("");
  const { data, feedback, reload } = useRead<Home>("/admin/content");
  const c = data?.content.find((x) => x.id === id);
  return (
    <>
      {feedback}
      {data &&
        (settings ? (
          <Settings c={data.conditions} done={reload} />
        ) : (
          <>
            <button onClick={() => edit("new")}>Добавить блок</button>
            {data.content.map((x) => (
              <div className="line" key={x.id}>
                {x.position} · {x.title} · {kinds[x.kind]} ·{" "}
                {x.enabled ? "Включён" : "Скрыт"}
                <button onClick={() => edit(x.id)}>Изменить</button>
              </div>
            ))}
            {id && (
              <Dialog
                title="Блок витрины"
                close={() => {
                  edit("");
                  reload();
                }}
              >
                {(id === "new" || c) && (
                  <Editor
                    key={id}
                    content
                    c={c}
                    done={(id) => {
                      edit(id);
                      reload();
                    }}
                  />
                )}
              </Dialog>
            )}
          </>
        ))}
    </>
  );
}
function Users({ audit }: { audit: boolean }) {
  const [offset, page] = useState(0),
    limit = audit ? 100 : 50;
  const { data, feedback, reload } = useRead<
    (S["AccountResponse"] | S["AuditEntryResponse"])[]
  >("/admin/" + (audit ? "audit" : "users") + "?offset=" + offset);
  return (
    <>
      {feedback}
      {data?.length === 0 && "Нет записей"}
      {data?.map((x) =>
        "change" in x ? (
          <details key={x.id}>
            <summary>
              {date(x.at)} · {x.target} · {x.reason}
            </summary>
            {x.author}
            <pre>{JSON.stringify(x.change, null, 2)}</pre>
          </details>
        ) : (
          <details key={x.id}>
            <summary>
              {x.email} · {x.role} {x.blocked && "Заблокирован"}
            </summary>
            <Form
              submit={async (v) => {
                await request("/admin/users/" + x.id, "PATCH", v);
                reload();
                return "Профиль обновлён";
              }}
            >
              {(["first_name", "last_name", "phone", "email"] as const).map(
                (k, i) => (
                  <label key={k}>
                    {["Имя", "Фамилия", "Телефон", "Почта"][i]}
                    <input name={k} defaultValue={x[k] || ""} />
                  </label>
                ),
              )}
            </Form>
            <Form
              label="Изменить доступ"
              submit={async (v) => {
                await request("/admin/users/" + x.id, "PUT", {
                  ...v,
                  blocked: !!v.blocked,
                });
                reload();
                return "Права обновлены";
              }}
            >
              <label>
                Роль
                <Choice name="role" defaultValue={x.role}>
                  <Options
                    values={{
                      ADMIN: "Администратор",
                      CUSTOMER: "Покупатель",
                      CHEF: "Повар",
                      COURIER: "Курьер",
                      OPERATOR: "Оператор",
                    }}
                  />
                </Choice>
              </label>
              <label>
                <input
                  type="checkbox"
                  name="blocked"
                  defaultChecked={x.blocked}
                />
                Заблокирован
              </label>
              <label>
                Причина
                <input name="reason" required />
              </label>
            </Form>
          </details>
        ),
      )}
      <Pager
        change={page}
        total={offset + (data?.length === limit ? limit + 1 : 0)}
        offset={offset}
        limit={limit}
      />
    </>
  );
}
const labels: Record<string, string> = {
  orders: "Заказы",
  revenue: "Выручка",
  average: "Средний чек",
  currency: "Валюта",
  as_of: "Время отчёта",
  filters: "Фильтры",
  current: "Сейчас",
  source: "Источники",
  method: "Получение",
  payment: "Оплата",
  hour: "Часы",
  day: "Дни",
  operator: "Операторы",
  products: "Товары",
  courier_cash: "Наличные курьеров",
  payments_by_staff: "Оплаты по сотрудникам",
  repeat_customers: "Повторные покупатели",
  staff: "Сотрудники",
  cancelled: "Отмены",
  load: "Нагрузка",
  confirmation: "Согласование, с",
  cooking: "Кухня, с",
  delivery: "Доставка, с",
  call_wait: "Ожидание звонка, с",
  start: "Начало",
  end_exclusive: "До (исключая)",
  duration_unit: "Единица времени",
  group: "Группа",
  name: "Название",
  units: "Количество",
  author: "Автор",
  actual: "Оплата",
  author_role: "Роль",
  courier: "Курьер",
  cash: "Наличные",
  product: "Товар",
};
function Value({ value: v }: { value: unknown }): React.ReactNode {
  if (Array.isArray(v))
    return v.length
      ? v.map((r, i) => (
          <div className="line" key={i}>
            <Value value={r} />
          </div>
        ))
      : "Нет данных";
  if (v && typeof v === "object")
    return Object.entries(v).map(([k, a]) => (
      <span key={k}>
        {labels[k] || k} · <Value value={a} />{" "}
      </span>
    ));
  return v == null ? "Нет данных" : String(v);
}
function Report() {
  const today = local().slice(0, 10);
  const [query, set] = useState("start=" + today + "&end=" + today);
  const { data, feedback } = useRead<S["SalesReportResponse"]>(
    "/admin/report?" + query,
  );
  return (
    <>
      <Form
        label="Показать"
        submit={async (v) => set(new URLSearchParams(v).toString())}
      >
        <div className="fields">
          <label>
            Начало
            <input required type="date" name="start" defaultValue={today} />
          </label>
          <label>
            Конец включительно
            <input required type="date" name="end" defaultValue={today} />
          </label>
        </div>
      </Form>
      {feedback}
      {data && (
        <>
          <h2>
            {data.orders} зак. · {money(data.revenue)} · средний чек{" "}
            {money(data.average)}
          </h2>
          {Object.entries(data).map(([k, v]) => (
            <div className="panel" key={k}>
              <strong>{labels[k] || k}</strong>
              <div>
                <Value value={v} />
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
export default function Admin({ profile }: { profile?: Profile }) {
  const [tab, set] = useState(0);
  return (
    <main className="work">
      <WorkTop profile={profile} section="admin" />
      <h1>Управление</h1>
      <div className="bar">
        {["Товары", "Витрина", "Условия", "Пользователи", "Отчёт", "Аудит"].map(
          (t, i) => (
            <button key={i} aria-pressed={i === tab} onClick={() => set(i)}>
              {t}
            </button>
          ),
        )}
      </div>
      <div key={tab}>
        {
          [
            <Products key="p" admin />,
            <ContentTab key="c" settings={false} />,
            <ContentTab key="s" settings />,
            <Users key="u" audit={false} />,
            <Report key="r" />,
            <Users key="a" audit />,
          ][tab]
        }
      </div>
    </main>
  );
}
