"use client";
import { Choice } from "./choice";
import logo from "../public/logo.png";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Heart,
  UserRound,
  ShoppingBag,
  Plus,
  Minus,
  Search,
  SlidersHorizontal,
  MapPin,
  Phone,
  ChevronDown,
  Flame,
  ClipboardList,
} from "lucide-react";
import {
  type S,
  type Product,
  type Home,
  request,
  error,
  money,
  payment,
  type Profile,
} from "./core";
import { Photo, Dialog, useRead, Options, Form, Parts } from "./ui";
import { Promos, Footer } from "./chrome";
import { Checkout } from "./order";
type Cart = S["CartResponse"];
type Block = S["ContentResponse"];
type Detail = S["ProductResponse"];
const sorts = {
  manual: "По порядку",
  popular: "Популярные",
  price: "Сначала дешевле",
  price_desc: "Сначала дороже",
  fresh: "Новинки",
  discount: "По скидке",
  weight: "По весу",
  created: "По дате добавления",
  updated: "По обновлению",
};
function portions(x: Product) {
  return [x.pieces && x.pieces + " шт.", x.weight_g && x.weight_g + " г"]
    .filter(Boolean)
    .join(" · ");
}
function SearchBox({
  value,
  reset,
  onSearch,
}: {
  value: string;
  reset: number;
  onSearch: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const reported = useRef(value);
  const search = useRef(onSearch);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    search.current = onSearch;
  }, [onSearch]);
  useEffect(() => {
    if (value === reported.current) return;
    clearTimeout(timer.current);
    reported.current = value;
    setText(value);
  }, [value]);
  useEffect(() => {
    if (!reset) return;
    clearTimeout(timer.current);
    reported.current = "";
    setText("");
  }, [reset]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <label className="search">
      <Search size={20} />
      <input
        aria-label="Поиск по меню"
        type="search"
        placeholder="Поиск по меню…"
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            const term = next.trim();
            reported.current = term;
            search.current(term);
          }, 200);
        }}
      />
    </label>
  );
}
function ProductInfo({
  x,
  d,
  full = false,
}: {
  x: Product;
  d?: Detail;
  full?: boolean;
}) {
  let description = d?.description?.trim() || "";
  if (x.ingredients && description.startsWith(x.ingredients))
    description = description.slice(x.ingredients.length).trim();
  if (
    /^100\s*гр?[. ]*[/]\s*\d+\s*ккал[.]?$/i.test(description) &&
    d?.kcal_per_100g
  )
    description = "";
  return (
    <>
      {!full && <h3>{x.name}</h3>}
      <div className="meta">
        {portions(x)} {x.spicy && <Flame aria-label="Острое" size={18} />}
      </div>
      <p>{x.ingredients?.replaceAll("\\", ", ")}</p>
      {d && (
        <>
          {description && <p>{description}</p>}
          {d.kcal_per_100g && <small>{d.kcal_per_100g} ккал на 100 г</small>}
          <Parts items={d.parts.map((i) => ({ ...i, parts: [] }))} />
        </>
      )}
    </>
  );
}
function Counter({
  quantity,
  active,
  name,
  onStep,
}: {
  quantity: number;
  active: boolean;
  name: string;
  onStep: (delta: number) => void;
}) {
  return quantity ? (
    <div className="counter">
      <button aria-label={"Уменьшить · " + name} onClick={() => onStep(-1)}>
        <Minus size={18} />
      </button>
      <b>{quantity}</b>
      <button
        aria-label={"Увеличить · " + name}
        disabled={!active || quantity >= 999}
        onClick={() => onStep(1)}
      >
        <Plus size={18} />
      </button>
    </div>
  ) : (
    <button
      className="primary add"
      disabled={!active}
      onClick={() => onStep(1)}
    >
      {active ? (
        <>
          <Plus size={18} /> В корзину
        </>
      ) : (
        "Нет в наличии"
      )}
    </button>
  );
}
function BuyRow({
  x,
  quantity,
  onStep,
}: {
  x: Product;
  quantity: number;
  onStep: (delta: number) => void;
}) {
  return (
    <div className="row buy">
      <div>
        <strong>{money(x.price)}</strong>{" "}
        {x.old_price && <del>{money(x.old_price)}</del>}
      </div>
      <Counter
        quantity={quantity}
        active={x.is_active}
        name={x.name}
        onStep={onStep}
      />
    </div>
  );
}
function HeartButton({
  x,
  favorite,
  onHeart,
}: {
  x: Product;
  favorite: boolean;
  onHeart: (x: Product) => void;
}) {
  return (
    <button
      className="heart"
      aria-label={"Избранное · " + x.name}
      aria-pressed={favorite}
      onClick={() => onHeart(x)}
    >
      <Heart size={21} fill={favorite ? "currentColor" : "none"} />
    </button>
  );
}
const DishCard = memo(function DishCard({
  x,
  quantity,
  favorite,
  first,
  onOpen,
  onHeart,
  onStep,
}: {
  x: Product;
  quantity: number;
  favorite: boolean;
  first: boolean;
  onOpen: (x: Product) => void;
  onHeart: (x: Product) => void;
  onStep: (id: string, delta: number) => void;
}) {
  return (
    <article className="dish">
      <a
        href={"/products/" + x.slug}
        onClick={(e) => {
          if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
            return;
          e.preventDefault();
          e.currentTarget.focus({ preventScroll: true });
          onOpen(x);
        }}
      >
        <Photo src={x.photo} alt="" first={first} />
        <ProductInfo x={x} />
      </a>
      <HeartButton x={x} favorite={favorite} onHeart={onHeart} />
      <BuyRow
        x={x}
        quantity={quantity}
        onStep={(delta) => onStep(x.id, delta)}
      />
    </article>
  );
});
export default function Store({
  data,
  items,
  block,
  product,
}: {
  data: Home;
  items: Product[];
  block: Block | null;
  product: Detail | null;
}) {
  const router = useRouter();
  const c = data.conditions;
  const sections = useMemo(
    () =>
      data.content.filter((x) => ["category", "collection"].includes(x.kind)),
    [data.content],
  );
  const [panel, open] = useState(""),
    [picked, pick] = useState<Product>(),
    [cart, setCart] = useState<Cart>(),
    [fav, setFav] = useState<S["FavoritesResponse"]>(),
    [profile, setUser] = useState<Profile>(),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [term, setTerm] = useState(""),
    [searchReset, resetSearch] = useState(0),
    [filters, filter] = useState(""),
    [only, like] = useState(false),
    [current, select] = useState(block || sections[0]),
    [last, remember] = useState("");
  const chain = useRef(Promise.resolve()),
    snapshot = useRef<Cart | undefined>(undefined),
    saved = useRef<S["FavoritesResponse"] | undefined>(undefined),
    count = useRef(0);
  const enqueue = useCallback((f: () => Promise<void>) => {
    wait(true);
    count.current++;
    chain.current = chain.current
      .then(f)
      .catch((e) => say(error(e)))
      .finally(() => {
        if (!--count.current) wait(false);
      });
  }, []);
  const update = useCallback((x: Cart) => {
    snapshot.current = x;
    setCart(x);
  }, []);
  useEffect(() => {
    let valid = true;
    try {
      remember(localStorage.getItem("lastOrder") || "");
    } catch {}
    enqueue(async () => {
      if (!valid) return;
      update(await request("/cart"));
      setFav(
        (saved.current = await request<S["FavoritesResponse"]>("/favorites")),
      );
      setUser(await request<Profile>("/users/me").catch(() => undefined));
      if (location.hash === "#cart") open("Корзина");
    });
    return () => {
      valid = false;
    };
  }, [enqueue, update]);
  const detail = useRead<Detail>(picked ? "/products/" + picked.id : "");
  const [found, setFound] = useState<Product[]>(),
    [failure, fail] = useState(""),
    [searching, setSearching] = useState(false),
    [retry, again] = useState(0);
  const filtered = !!(term || filters);
  useEffect(() => {
    let alive = true;
    fail("");
    if (!filtered) {
      setSearching(false);
      return;
    }
    setSearching(true);
    (async () => {
      const list: Product[] = [];
      let next: number | null = 0;
      while (alive && next != null) {
        const p: S["CatalogPageResponse"] = await request(
          "/products?limit=100&offset=" +
            next +
            "&" +
            filters +
            (term ? "&q=" + encodeURIComponent(term) : ""),
        );
        list.push(...p.items);
        next = p.next;
      }
      if (alive) {
        setFound(list);
        setSearching(false);
      }
    })().catch((e) => {
      if (alive) {
        fail(error(e));
        setSearching(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [filtered, term, filters, retry]);
  const favorites = useMemo(() => fav?.items.map((i) => i.id) || [], [fav]);
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const quantities = useMemo(
    () => new Map((cart?.items || []).map((i) => [i.id, i.quantity])),
    [cart],
  );
  const heart = useCallback(
    (x: Product) => {
      enqueue(async () => {
        const add = !saved.current?.items.some((i) => i.id === x.id);
        setFav(
          (saved.current = await request<S["FavoritesResponse"]>(
            "/favorites/" + x.id + "?add=" + add,
            "PUT",
          )),
        );
      });
    },
    [enqueue],
  );
  const changeQuantity = useCallback(
    (id: string, delta: number) => {
      enqueue(async () => {
        const current =
          snapshot.current?.items.find((i) => i.id === id)?.quantity || 0;
        const value = Math.min(999, Math.max(0, current + delta));
        update(await request("/cart/" + id, "PUT", { quantity: value }));
      });
    },
    [enqueue, update],
  );
  const openProduct = useCallback((x: Product) => {
    pick(x);
    open(x.name);
  }, []);
  const details = useCallback(() => open("Доставка и самовывоз"), []);
  function counter(id: string, active: boolean, name: string) {
    return (
      <Counter
        quantity={quantities.get(id) || 0}
        active={active}
        name={name}
        onStep={(delta) => changeQuantity(id, delta)}
      />
    );
  }
  function buy(x: Product) {
    return (
      <BuyRow
        x={x}
        quantity={quantities.get(x.id) || 0}
        onStep={(delta) => changeQuantity(x.id, delta)}
      />
    );
  }
  function card(x: Product, index = 9) {
    return (
      <DishCard
        key={x.id}
        x={x}
        quantity={quantities.get(x.id) || 0}
        favorite={favoriteSet.has(x.id)}
        first={index < 2}
        onOpen={openProduct}
        onHeart={heart}
        onStep={changeQuantity}
      />
    );
  }
  function full(x: Product, d?: Detail) {
    return (
      <div className="full">
        <Photo first src={x.photo} alt={x.name} />
        <div>
          <HeartButton x={x} favorite={favoriteSet.has(x.id)} onHeart={heart} />
          <ProductInfo x={x} d={d} full />
          {buy(x)}
        </div>
      </div>
    );
  }
  const byId = useMemo(() => new Map(items.map((x) => [x.id, x])), [items]);
  const list = only
    ? items.filter((x) => favoriteSet.has(x.id))
    : filtered
      ? found || []
      : current
        ? (current.products || []).flatMap((id) => byId.get(id) || [])
        : items;
  const title = only
    ? "Избранное"
    : filtered
      ? "Результаты"
      : current?.title || "Меню";
  const close = () => {
    open("");
    pick(undefined);
  };
  const contacts = (
    <>
      <p>{c.address}</p>
      <a href={"tel:" + c.phone}>{c.phone}</a>
      <p>
        {c.delivery ? "Доставка от " + money(c.minimum) : "Доставка недоступна"}{" "}
        ·{" "}
        {c.pickup
          ? "Самовывоз от " + money(c.pickup_minimum)
          : "Самовывоз недоступен"}
      </p>
      <p>
        Оплата при получении · {c.payments.map((k) => payment[k]).join(", ")}
      </p>
      {c.delivery && (
        <p>
          Тарифы доставки · {Object.values(c.tariffs).map(money).join(" / ")}.
          Точную стоимость уточнит оператор.
        </p>
      )}
      <div className="bar">
        {c.hours.map((h, i) => (
          <small key={i}>
            {"Пн Вт Ср Чт Пт Сб Вс".split(" ")[i]} {h?.join("–") || "выходной"}
          </small>
        ))}
      </div>
      {Object.entries(c.exceptions).map(([k, h]) => (
        <p key={k}>
          {k} · {h?.join("–") || "Выходной"}
        </p>
      ))}
      {Object.entries(c.contacts).map(([k, v]) => (
        <p key={k}>
          {k} · {v}
        </p>
      ))}
      <p>{c.policy}</p>
    </>
  );
  const notice = msg && (
    <div role="alert">
      {msg} <button onClick={() => say("")}>Понятно</button>
    </div>
  );
  const params = new URLSearchParams(filters);
  const staff = !!profile && profile.role !== "CUSTOMER";
  return (
    <>
      <a className="skip" href="#menu">
        Перейти к меню
      </a>
      <header id="top">
        <div className="wrap row">
          <a href="/" aria-label="Меню">
            <img
              width="671"
              height="669"
              className="logo"
              src={logo.src}
              alt={c.name}
            />
          </a>
          <button
            className="plain city"
            onClick={() => open("Доставка и самовывоз")}
          >
            <MapPin size={20} />
            Тюмень
            <ChevronDown size={16} />
          </button>
          <button
            className="plain wide"
            onClick={() => open("Доставка и самовывоз")}
          >
            Доставка и оплата
          </button>
          <a aria-label={c.phone} className="phone" href={"tel:" + c.phone}>
            <Phone size={19} />
            <span>{c.phone}</span>
          </a>
          <button
            aria-label="Избранное"
            aria-pressed={only}
            onClick={() => {
              if (product || block) open("Избранное");
              else like(!only);
            }}
          >
            <Heart />
          </button>
          <a
            className="btn"
            aria-label={staff ? "Рабочее место" : "Кабинет"}
            href={staff ? "/work" : "/account"}
          >
            {staff ? <ClipboardList /> : <UserRound />}
            <span className="wide">
              {staff ? "Рабочее место" : profile?.first_name || "Войти"}
            </span>
          </a>
          <button
            aria-live="polite"
            className="primary bag"
            onClick={() => open("Корзина")}
          >
            <ShoppingBag size={21} /> Корзина{" "}
            <span>{money(cart?.total || "0")}</span>
          </button>
        </div>
      </header>
      <main id="menu">
        {!panel && notice}
        {last && <a href={"/orders/" + last}>Статус заказа →</a>}
        {c.closed && <p role="alert">Приём заказов закрыт</p>}
        {c.announcement && <p>{c.announcement}</p>}
        {product ? (
          <>
            <a href="/">← Меню</a>
            <h1>{product.name}</h1>
            {full(product, product)}
          </>
        ) : (
          <>
            {!block && !only && !filtered && current === sections[0] && (
              <Promos items={items} show={openProduct} />
            )}
            <nav className="categories">
              {sections.map((s) => (
                <a
                  key={s.id}
                  aria-current={
                    !only && !filtered && current?.id === s.id
                      ? "page"
                      : undefined
                  }
                  href={"/sections/" + s.slug}
                  onClick={(e) => {
                    if (
                      block ||
                      e.ctrlKey ||
                      e.metaKey ||
                      e.shiftKey ||
                      e.altKey ||
                      e.button
                    )
                      return;
                    e.preventDefault();
                    select(s);
                    setTerm("");
                    resetSearch((n) => n + 1);
                    filter("");
                    like(false);
                    const nav = e.currentTarget.parentElement,
                      box = e.currentTarget.getBoundingClientRect(),
                      area = nav?.getBoundingClientRect();
                    if (
                      nav &&
                      area &&
                      (box.left < area.left || box.right > area.right)
                    )
                      nav.scrollBy({
                        left:
                          box.left -
                          area.left -
                          (box.right > area.right
                            ? box.right - area.right + 12
                            : 12),
                        behavior: matchMedia("(prefers-reduced-motion: reduce)")
                          .matches
                          ? "auto"
                          : "smooth",
                      });
                    window.scrollTo(0, 0);
                  }}
                >
                  {s.title}
                </a>
              ))}
            </nav>
            {!block &&
              data.content
                .filter((x) => !sections.includes(x))
                .map((x) => {
                  const inner = (
                    <>
                      <Photo src={x.photo} alt="" />
                      <strong>{x.title}</strong>
                      <p>{x.body}</p>
                    </>
                  );
                  return (
                    <section key={x.id}>
                      {x.target ? <a href={x.target}>{inner}</a> : inner}
                      {x.products?.length ? (
                        <div className="grid">
                          {x.products.flatMap((id) =>
                            byId.has(id) ? [card(byId.get(id)!)] : [],
                          )}
                        </div>
                      ) : null}
                    </section>
                  );
                })}
            <div className="bar tools">
              <h1>
                {title} <sup>{list.length}</sup>
              </h1>
              {!only && current?.kind !== "page" && (
                <>
                  <SearchBox
                    value={term}
                    reset={searchReset}
                    onSearch={setTerm}
                  />
                  <button
                    aria-pressed={!!filters}
                    onClick={() => open("Фильтры")}
                  >
                    <SlidersHorizontal size={19} /> Фильтры
                  </button>
                </>
              )}
            </div>
            {!only && !filtered && current && (
              <>
                <Photo src={current.photo} alt="" />
                {current.body && <p>{current.body}</p>}
              </>
            )}
            {failure ? (
              <p role="alert">
                {failure}
                <button onClick={() => again(retry + 1)}>Повторить</button>
              </p>
            ) : filtered && !found && !only ? (
              <p role="status">Ищем…</p>
            ) : list.length ? (
              <div className="grid" aria-busy={searching || undefined}>
                {list.map(card)}
              </div>
            ) : (
              current?.kind !== "page" && (
                <p>
                  {only ? "Здесь появятся любимые блюда" : "Блюд не найдено"}
                </p>
              )
            )}
          </>
        )}
      </main>
      <Footer c={c} sections={sections} details={details} />
      {panel && (
        <Dialog title={panel} close={close}>
          {notice}
          {picked ? (
            <>
              {detail.feedback}
              {full(detail.data || picked, detail.data)}
            </>
          ) : panel === "Избранное" ? (
            <>
              {fav?.items.map((i) => ("name" in i ? card(i) : null))}
              {!favorites.length && "Здесь появятся любимые блюда"}
            </>
          ) : panel === "Корзина" ? (
            <>
              {!cart?.items.length ? (
                <p>В корзине пока пусто</p>
              ) : (
                <>
                  {cart.items.map((i) => (
                    <div className="line" key={i.id}>
                      {"name" in i && <Photo src={i.photo} alt="" />}
                      <div>
                        <b>{"name" in i ? i.name : "Позиция удалена"}</b>
                        <small>
                          {i.subtotal ? money(i.subtotal) : "Нет в наличии"}
                        </small>
                      </div>
                      {counter(
                        i.id,
                        i.is_active,
                        "name" in i ? i.name : "Удалить",
                      )}
                    </div>
                  ))}
                  {!!cart.upsell.length && (
                    <>
                      <h3>Добавить к заказу</h3>
                      {cart.upsell.map((x) => (
                        <div className="line" key={x.id}>
                          {x.name} · {money(x.price)}
                          {counter(x.id, x.is_active, x.name)}
                        </div>
                      ))}
                    </>
                  )}
                  <button
                    className="primary stretch"
                    disabled={
                      busy || cart.items.some((i) => !i.is_active) || c.closed
                    }
                    onClick={() => open("Оформление")}
                  >
                    К оформлению · {money(cart.total)}
                  </button>
                </>
              )}
            </>
          ) : panel === "Оформление" ? (
            <>
              <button onClick={() => open("Корзина")}>← Корзина</button>
              <Checkout
                home={data}
                total={cart?.total}
                profile={profile}
                done={async (id) => {
                  try {
                    localStorage.setItem("lastOrder", id);
                  } catch {}
                  await request<Cart>("/cart")
                    .then(update)
                    .catch(() => {});
                  router.push("/orders/" + id);
                }}
              />
            </>
          ) : panel === "Фильтры" ? (
            <Form
              label="Показать"
              submit={async (v) => {
                filter(
                  new URLSearchParams(
                    Object.entries(v)
                      .filter(
                        ([k, v]) => v && !(k === "sort" && v === "manual"),
                      )
                      .map(([k, v]) => [k === v ? "sections" : k, v]),
                  ).toString(),
                );
                close();
              }}
            >
              <label>
                Сортировка
                <Choice
                  name="sort"
                  defaultValue={params.get("sort") || "manual"}
                >
                  <Options values={sorts} />
                </Choice>
              </label>
              <div className="fields">
                {["minimum", "maximum"].map((k, n) => (
                  <label key={k}>
                    {n ? "До, ₽" : "От, ₽"}
                    <input
                      type="number"
                      step=".01"
                      min="0"
                      name={k}
                      defaultValue={params.get(k) || ""}
                    />
                  </label>
                ))}
              </div>
              {Object.entries({
                available: "В наличии",
                new: "Новинки",
                spicy: "Острые",
                discount: "Со скидкой",
              }).map(([k, t]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    name={k}
                    value="true"
                    defaultChecked={params.has(k)}
                  />{" "}
                  {t}
                </label>
              ))}
              {sections.map((s) => (
                <label key={s.id}>
                  <input
                    type="checkbox"
                    name={s.id}
                    value={s.id}
                    defaultChecked={params.getAll("sections").includes(s.id)}
                  />{" "}
                  {s.title}
                </label>
              ))}
              <button
                type="button"
                onClick={() => {
                  filter("");
                  setTerm("");
                  resetSearch((n) => n + 1);
                  close();
                }}
              >
                Сбросить
              </button>
            </Form>
          ) : (
            contacts
          )}
        </Dialog>
      )}
    </>
  );
}
