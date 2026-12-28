"use client";
import { Choice } from "./choice";
import logo from "../public/logo.png";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  MapPin,
  Monitor,
  PackageOpen,
  Pencil,
  ReceiptText,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  date,
  error,
  method,
  money,
  request,
  status,
  type Profile,
  type S,
} from "./core";
import { Form, Logout, Options, Pager, useRead } from "./ui";
import { Address, address } from "./order";
const auth = {
  login: "Войти",
  register: "Регистрация",
  forgot: "Забыли пароль?",
  confirmation: "Подтвердить почту",
  reset: "Сохранить пароль",
  code: "Подтвердить вход",
};
function Person({ user }: { user?: Profile }) {
  return (
    <div className="fields">
      <label>
        Имя
        <input
          name="first_name"
          autoComplete="given-name"
          defaultValue={user?.first_name}
          required
        />
      </label>
      <label>
        Фамилия
        <input
          name="last_name"
          autoComplete="family-name"
          defaultValue={user?.last_name}
          required
        />
      </label>
    </div>
  );
}
const email = (
  <label>
    Электронная почта
    <input type="email" name="email" autoComplete="email" required />
  </label>
);
const password = (
  <label>
    Пароль
    <input
      type="password"
      name="password"
      autoComplete="current-password"
      required
    />
  </label>
);
const code = (
  <label>
    Код из письма
    <input
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      required
    />
  </label>
);
const newPassword = (
  <label>
    Новый пароль
    <input
      type="password"
      name="new_password"
      autoComplete="new-password"
      required
    />
  </label>
);
export function Login({
  kind,
  id,
  staff = false,
}: {
  kind: string;
  id: string;
  staff?: boolean;
}) {
  const router = useRouter();
  const [mode, choose] = useState<keyof typeof auth>(
      kind === "confirmation" || kind === "reset" ? kind : "login",
    ),
    [token, save] = useState("");
  const check = useRead<S["VerificationCheckResponse"]>(
    mode === "confirmation"
      ? "/auth/verify-email/" + encodeURIComponent(id)
      : "",
  );
  const modes = staff
    ? (["login", "forgot"] as const)
    : (["login", "register", "forgot"] as const);
  return (
    <main className={"auth" + (staff ? " work" : "")}>
      <div className="auth-card">
        <a className="auth-back" href="/">
          <ArrowLeft size={17} aria-hidden="true" /> В меню
        </a>
        {staff && <p className="auth-eyebrow">Рабочее место</p>}
        <h1>{auth[mode]}</h1>
        {check.feedback}
        {check.data && !check.data.valid && <p>Ссылка недействительна</p>}
        <Form
          key={mode}
          label={auth[mode]}
          disabled={mode === "confirmation" && !check.data?.valid}
          submit={async (v) => {
            if (mode === "login") {
              const r = await request<S["LoginTokenResponse"]>(
                "/auth/login",
                "POST",
                v,
              );
              save(r.login_token);
              choose("code");
              return;
            }
            if (mode === "code") {
              await request("/auth/2fa/verify", "POST", {
                login_token: token,
                code: v.code,
              });
              await Promise.allSettled(
                ["/cart", "/favorites"].map((path) => request(path)),
              );
              let profile: Profile | undefined;
              try {
                profile = await request<Profile>("/users/me");
              } catch {}
              location.assign(
                profile && profile.role !== "CUSTOMER" ? "/work" : "/account",
              );
              return;
            }
            if (mode === "register" || mode === "forgot") {
              await request(
                mode === "register"
                  ? "/auth/register"
                  : "/auth/password-reset/request",
                "POST",
                v,
              );
              return "Проверьте почту и откройте ссылку из письма.";
            }
            await request(
              mode === "reset"
                ? "/auth/password-reset/confirm"
                : "/auth/verify-email",
              "POST",
              { token: id, ...v },
            );
            router.push("/account");
          }}
        >
          {["login", "register", "forgot"].includes(mode) && email}
          {mode === "register" && <Person />}
          {["login", "register"].includes(mode) && password}
          {mode === "code" && code}
          {mode === "reset" && newPassword}
        </Form>
        <div className="bar auth-modes">
          {modes
            .filter((k) => k !== mode)
            .map((k) => (
              <button key={k} type="button" onClick={() => choose(k)}>
                {auth[k]}
              </button>
            ))}
        </div>
      </div>
    </main>
  );
}
function AccountHeader() {
  return (
    <header className="subhead">
      <div className="wrap row">
        <a className="subhead-brand" href="/" aria-label="Всё по 99 — в меню">
          <img
            width="671"
            height="669"
            className="logo"
            src={logo.src}
            alt=""
          />
          <span className="subhead-title">Кабинет</span>
        </a>
        <a className="subhead-link" href="/">
          <ArrowLeft size={17} aria-hidden="true" /> В меню
        </a>
      </div>
    </header>
  );
}
function Addresses() {
  const list = useRead<S["AddressResponse"][]>("/addresses");
  const [item, edit] = useState<S["AddressResponse"]>(),
    [msg, say] = useState(""),
    [rev, bump] = useState(0);
  return (
    <>
      {list.feedback}
      {msg && <p role="alert">{msg}</p>}
      {list.data?.length ? (
        <div className="address-list">
          {list.data.map((x) => {
            const text = Object.values(x.data).filter(Boolean).join(", ");
            return (
              <div className="address-card" key={x.id}>
                <span className="address-text">
                  {text}
                  {x.preferred && <span className="tag">Основной</span>}
                </span>
                <div className="address-actions">
                  <button
                    type="button"
                    aria-label={"Изменить адрес: " + text}
                    onClick={() => edit(x)}
                  >
                    <Pencil size={16} aria-hidden="true" /> Изменить
                  </button>
                  <button
                    type="button"
                    className="danger-text"
                    aria-label={"Удалить адрес: " + text}
                    onClick={async () => {
                      if (confirm("Удалить адрес?"))
                        try {
                          await request("/addresses/" + x.id, "DELETE");
                          edit(undefined);
                          bump((n) => n + 1);
                          list.reload();
                        } catch (e) {
                          say(error(e));
                        }
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" /> Удалить
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        list.data && (
          <div className="empty-state compact">
            <span className="empty-icon" aria-hidden="true">
              <MapPin size={24} />
            </span>
            <p>Сохранённых адресов пока нет</p>
          </div>
        )
      )}
      <div className="address-form">
        <h3>{item ? "Изменить адрес" : "Добавить адрес"}</h3>
        <Form
          label={item ? "Сохранить адрес" : "Добавить адрес"}
          key={(item?.id || "new") + ":" + rev}
          cancel={item ? () => edit(undefined) : undefined}
          submit={async (v) => {
            await request(
              "/addresses" + (item ? "/" + item.id : ""),
              item ? "PUT" : "POST",
              { ...address(v), preferred: !!v.preferred },
            );
            list.reload();
            edit(undefined);
            bump((n) => n + 1);
            return "Адрес сохранён";
          }}
        >
          <Address data={item?.data} />
          <label>
            <input
              type="checkbox"
              name="preferred"
              defaultChecked={item?.preferred}
            />
            Основной адрес
          </label>
        </Form>
      </div>
    </>
  );
}
function Orders() {
  const [group, set] = useState("active"),
    [offset, page] = useState(0),
    [sort, order] = useState("recent"),
    [changes, show] = useState<string[]>();
  const list = useRead<S["OrderHistoryResponse"]>(
    "/orders?group=" + group + "&sort=" + sort + "&offset=" + offset,
    0,
    20000,
  );
  return (
    <>
      <div className="account-toolbar">
        <div className="segmented" role="group" aria-label="Группа заказов">
          {["active", "history"].map((k) => {
            const count = list.data?.counts[k];
            return (
              <button
                type="button"
                aria-pressed={group === k}
                key={k}
                onClick={() => {
                  set(k);
                  page(0);
                  show(undefined);
                }}
              >
                {k === "active" ? "Активные" : "История"}
                {count != null && <span className="count">{count}</span>}
              </button>
            );
          })}
        </div>
        <div className="account-sort">
          <Choice
            aria-label="Сортировка"
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              page(0);
            }}
          >
            <Options
              values={{
                recent: "Сначала новые",
                oldest: "Сначала старые",
                updated: "По обновлению",
              }}
            />
          </Choice>
        </div>
      </div>
      {changes && (
        <div className="account-changes" role="status">
          <strong>Корзина обновлена</strong>
          <ul>
            {changes.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
          <a href="/#cart">В корзину →</a>
        </div>
      )}
      {list.feedback}
      {list.data?.items.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">
            <PackageOpen size={26} />
          </span>
          <p>Заказов пока нет</p>
          <a className="btn" href="/">
            Перейти в меню
          </a>
        </div>
      )}
      {!!list.data?.items.length && (
        <div className="order-list">
          {list.data.items.map((x) => (
            <article className="order-card" key={x.id}>
              <a className="order-link" href={"/orders/" + x.id}>
                <span className="order-number">№{x.number}</span>
                <span className="order-meta">
                  {date(x.created)} ·{" "}
                  {method[x.method as keyof typeof method]}
                </span>
              </a>
              <span className={"status-pill status-" + x.status}>
                {status[x.status]}
              </span>
              <Form
                label="Повторить"
                variant="secondary"
                submit={async () => {
                  const r = await request<S["RepeatOrderResponse"]>(
                    "/orders/" + x.id + "/repeat",
                    "POST",
                  );
                  const old = await request<S["OrderResponse"]>(
                    "/orders/" + x.id,
                  );
                  show(
                    r.changes.map(
                      (i) =>
                        (old.items.find((p) => p.product === i.id)?.name ||
                          "Блюдо") +
                        " · " +
                        money(i.was) +
                        " → " +
                        (i.now ? money(i.now) : "Нет в наличии"),
                    ),
                  );
                }}
              >
                {null}
              </Form>
            </article>
          ))}
        </div>
      )}
      <Pager offset={offset} total={list.data?.total || 0} change={page} />
    </>
  );
}
function ProfileTab({
  user,
  reload,
}: {
  user: Profile;
  reload: () => void;
}) {
  const contact = useRead<S["ContactInfoResponse"]>("/me/contact");
  return (
    <>
      <div className="account-block">
        <h3>Имя и фамилия</h3>
        <p className="muted">Эти данные видны в заказах и письмах.</p>
        <Form
          submit={async (v) => {
            await request("/users/me", "PATCH", v);
            reload();
            return "Данные сохранены";
          }}
        >
          <Person user={user} />
        </Form>
      </div>
      <div className="account-block">
        <h3>Телефон</h3>
        <p className="muted">
          По нему оператор свяжется для согласования заказа.
        </p>
        {contact.feedback}
        <Form
          key={contact.data?.phone}
          submit={async (v) => {
            await request("/me/contact", "PUT", v);
            contact.reload();
            reload();
            return "Телефон сохранён";
          }}
        >
          <label>
            Телефон
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              defaultValue={contact.data?.phone || ""}
              required
            />
          </label>
        </Form>
      </div>
    </>
  );
}
function Security() {
  const router = useRouter();
  const sessions = useRead<S["SessionResponse"][]>("/auth/sessions");
  return (
    <>
      <div className="account-block">
        <h3>Электронная почта</h3>
        <p className="muted">
          Смена адреса проходит в два шага: новый адрес, затем код из письма.
        </p>
        <div className="email-change">
          <div className="email-step">
            <h4>1. Новый адрес</h4>
            <Form
              label="Отправить код"
              submit={async (v) => {
                await request("/me/email", "POST", v);
                return "Код отправлен";
              }}
            >
              {email}
              {password}
            </Form>
          </div>
          <div className="email-step">
            <h4>2. Код из письма</h4>
            <Form
              label="Подтвердить"
              submit={async (v) => {
                await request("/me/email/verify", "POST", v);
                location.reload();
              }}
            >
              {code}
            </Form>
          </div>
        </div>
      </div>
      <div className="account-block">
        <h3>Пароль</h3>
        <p className="muted">Введите текущий пароль и новый.</p>
        <Form
          submit={async (v) => {
            await request("/auth/password/change", "POST", v);
            return "Пароль изменён";
          }}
        >
          <label>
            Текущий пароль
            <input
              type="password"
              required
              name="current_password"
              autoComplete="current-password"
            />
          </label>
          {newPassword}
        </Form>
      </div>
      <div className="account-block">
        <h3>Активные сеансы</h3>
        {sessions.feedback}
        {sessions.data &&
          (sessions.data.length ? (
            <div className="session-list">
              {sessions.data.map((x, i) => (
                <div className="session-row" key={i}>
                  <Monitor size={18} aria-hidden="true" />
                  <span>{x.user_agent}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Активных сеансов не найдено.</p>
          ))}
        <div className="security-actions">
          <Form
            label="Выйти на других устройствах"
            variant="secondary"
            submit={async () => {
              await request("/auth/logout-others", "POST");
              sessions.reload();
            }}
          >
            {null}
          </Form>
          <Form
            label="Выйти везде"
            variant="secondary"
            submit={async () => {
              await request("/auth/logout-all", "POST");
              router.replace("/");
              router.refresh();
            }}
          >
            {null}
          </Form>
        </div>
      </div>
      <div className="account-block danger-zone">
        <h3>Удаление аккаунта</h3>
        <p className="muted">
          Аккаунт и сохранённые данные будут удалены без возможности
          восстановления.
        </p>
        <Form
          label="Удалить аккаунт"
          variant="danger"
          submit={async () => {
            if (
              !confirm("Удалить аккаунт без возможности восстановления?")
            )
              return;
            await request("/users/me", "DELETE");
            router.replace("/");
            router.refresh();
          }}
        >
          {null}
        </Form>
      </div>
    </>
  );
}
const tabs = [
  {
    key: "orders",
    label: "Заказы",
    hint: "Активные и завершённые заказы, повтор в один клик.",
    icon: ReceiptText,
  },
  {
    key: "profile",
    label: "Профиль",
    hint: "Как к вам обращаться и куда звонить по заказу.",
    icon: UserRound,
  },
  {
    key: "addresses",
    label: "Адреса",
    hint: "Адреса для доставки. Один можно выбрать основным.",
    icon: MapPin,
  },
  {
    key: "security",
    label: "Безопасность",
    hint: "Почта, пароль, активные сеансы и удаление аккаунта.",
    icon: ShieldCheck,
  },
] as const;
type TabKey = (typeof tabs)[number]["key"];
function initials(user: Profile) {
  const first = user.first_name?.trim() || user.email || "";
  const last = user.last_name?.trim() || "";
  return ((first[0] || "") + (last[0] || "")).toUpperCase() || "—";
}
export function Account({
  user,
  reload,
}: {
  user: Profile;
  reload: () => void;
}) {
  const [tab, set] = useState<TabKey>("orders");
  const active = tabs.find((item) => item.key === tab) || tabs[0];
  const name =
    [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email;
  return (
    <>
      <AccountHeader />
      <main className="account-page">
        <div className="account-layout">
          <aside className="account-side">
            <div className="account-who">
              <span className="avatar" aria-hidden="true">
                {initials(user)}
              </span>
              <div>
                <h1>{name}</h1>
                <p>{user.email}</p>
              </div>
            </div>
            <nav className="account-nav" aria-label="Разделы кабинета">
              {tabs.map(({ key, label, icon: Icon }) => (
                <button
                  type="button"
                  key={key}
                  aria-current={tab === key ? "page" : undefined}
                  onClick={() => set(key)}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
            <div className="account-side-foot">
              <Logout redirect="/" className="logout-btn" label="Выйти" />
            </div>
          </aside>
          <section
            className="account-content"
            aria-labelledby="account-section-title"
          >
            <div className="account-panel-head">
              <h2 id="account-section-title">{active.label}</h2>
              <p>{active.hint}</p>
            </div>
            {tab === "orders" ? (
              <Orders />
            ) : tab === "profile" ? (
              <ProfileTab user={user} reload={reload} />
            ) : tab === "addresses" ? (
              <Addresses />
            ) : (
              <Security />
            )}
          </section>
        </div>
      </main>
    </>
  );
}
