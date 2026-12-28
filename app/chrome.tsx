"use client";
import { memo, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Cookie,
  MapPin,
  Clock3,
} from "lucide-react";
import { money, payment, type Product, type Conditions, type S } from "./core";
import bakedBanner from "../public/promos/0.jpg";
import tempuraBanner from "../public/promos/1.jpg";
import philadelphiaBanner from "../public/promos/2.jpg";
import threeKiloBanner from "../public/promos/3.jpg";
import oneKiloBanner from "../public/promos/4.jpg";

// В оригинальных макетах цена и порция уже напечатаны.
const ads = [
  ["zapechenyj", 999, 40, bakedBanner.src],
  ["set-tempurnyj", 1099, 40, tempuraBanner.src],
  ["set-filadelfiya-2", 2399, 40, philadelphiaBanner.src],
  ["set-3kg", 1999, 120, threeKiloBanner.src],
  ["1kg-rollov", 799, 40, oneKiloBanner.src],
] as const;
export const Promos = memo(function Promos({
  items,
  show,
}: {
  items: Product[];
  show: (p: Product) => void;
}) {
  const slides = ads.flatMap(([slug, price, pieces, src]) => {
    const p = items.find((x) => x.slug === slug);
    return p?.is_active && Number(p.price) === price && p.pieces === pieces
      ? [{ p, src }]
      : [];
  });
  const [current, go] = useState(0),
    [paused, pause] = useState(false);
  const region = useRef<HTMLElement>(null);
  const start = useRef<number | null>(null);
  const count = slides.length;
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => pause(media.matches);
    check();
    media.addEventListener("change", check);
    return () => media.removeEventListener("change", check);
  }, []);
  useEffect(() => {
    if (count < 2 || paused) return;
    const t = setInterval(() => {
      if (
        !document.hidden &&
        !(
          matchMedia("(hover: hover)").matches &&
          region.current?.matches(":hover")
        )
      )
        go((n) => (n + 1) % count);
    }, 6000);
    return () => clearInterval(t);
  }, [count, paused]);
  if (!count) return null;
  const index = current % count;
  function step(dir: number) {
    pause(true);
    go((index + dir + count) % count);
  }
  return (
    <section
      className="promos"
      aria-label="Предложения на сеты"
      aria-roledescription="Карусель"
      ref={region}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) pause(true);
      }}
    >
      <div
        className="promos-track"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (start.current !== null) {
            const dx = e.changedTouches[0].clientX - start.current;
            if (Math.abs(dx) > 40) step(dx > 0 ? -1 : 1);
          }
          start.current = null;
        }}
      >
        {slides.map(({ p, src }, i) => (
          <a
            key={src}
            href={"/products/" + p.slug}
            aria-hidden={i !== index}
            tabIndex={i === index ? 0 : -1}
            onClick={(e) => {
              if (e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)
                return;
              e.preventDefault();
              e.currentTarget.focus({ preventScroll: true });
              pause(true);
              show(p);
            }}
          >
            <img
              src={src}
              width="2560"
              height="194"
              alt={p.name + ", " + p.pieces + " шт. за " + money(p.price)}
              fetchPriority={i === 0 ? "high" : "low"}
            />
          </a>
        ))}
      </div>
      {count > 1 && (
        <>
          <button aria-label="Предыдущий баннер" onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Следующий баннер" onClick={() => step(1)}>
            <ChevronRight />
          </button>
          <div className="markers">
            {slides.map(({ p }, i) => (
              <button
                key={p.id}
                aria-label={"Показать " + p.name}
                aria-pressed={i === index}
                onClick={() => {
                  pause(true);
                  go(i);
                }}
              />
            ))}
            <button
              aria-label={
                paused ? "Запустить карусель" : "Приостановить карусель"
              }
              onClick={() => pause(!paused)}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        </>
      )}
    </section>
  );
});

const key = "vse99-cookie-notice-v1";
export function Cookies() {
  const [visible, set] = useState(false);
  useEffect(() => {
    try {
      set(localStorage.getItem(key) !== "yes");
    } catch {
      set(true);
    }
    const sync = (e: StorageEvent) => {
      if (e.key === key) set(e.newValue !== "yes");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return visible ? (
    <aside className="cookies" aria-label="Использование cookie">
      <Cookie size={25} />
      <p>Используем cookie для входа, корзины и избранного.</p>
      <button
        onClick={() => {
          try {
            localStorage.setItem(key, "yes");
          } catch {}
          set(false);
        }}
      >
        Принимаю
      </button>
    </aside>
  ) : null;
}

function schedule(c: Conditions) {
  const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const rows: { first: string; last: string; hours: string }[] = [];
  c.hours.forEach((v, i) => {
    const hours = v?.join(" – ") || "Выходной",
      prev = rows.at(-1);
    if (prev?.hours === hours) prev.last = days[i];
    else rows.push({ first: days[i], last: days[i], hours });
  });
  return rows.map(({ first, last, hours }) => (
    <div key={first} className="hours">
      <span>{first === last ? first : first + "–" + last}</span>
      <b>{hours}</b>
    </div>
  ));
}
export const Footer = memo(function Footer({
  c,
  sections,
  details,
}: {
  c: Conditions;
  sections: S["ContentResponse"][];
  details: () => void;
}) {
  return (
    <footer className="site-end">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <h2>{c.name}</h2>
            <a className="call" href={"tel:" + c.phone}>
              {c.phone}
            </a>
            <p>{c.address}</p>
            <a
              className="map"
              href={
                "https://yandex.ru/maps/?text=" + encodeURIComponent(c.address)
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть на карте <ArrowUpRight size={17} />
            </a>
            {Object.entries(c.contacts).map(([k, v]) => (
              <p key={k}>
                {k} · {v}
              </p>
            ))}
          </div>
          <div>
            <h3>
              <Clock3 size={19} />
              Часы работы
            </h3>
            {schedule(c)}
            {Object.entries(c.exceptions).map(([d, h]) => (
              <p key={d}>
                {d} · {h?.join("–") || "Выходной"}
              </p>
            ))}
            <p>Время тюменское</p>
          </div>
          <div>
            <h3>
              <MapPin size={19} />
              Как получить заказ
            </h3>
            <p>
              {c.delivery
                ? "Доставка от " + money(c.minimum)
                : "Доставка недоступна"}
            </p>
            <p>
              {c.pickup
                ? Number(c.pickup_minimum)
                  ? "Самовывоз от " + money(c.pickup_minimum)
                  : "Самовывоз без минимальной суммы"
                : "Самовывоз недоступен"}
            </p>
            <p>
              Оплата при получении ·{" "}
              {c.payments.map((k) => payment[k].toLowerCase()).join(", ")}
            </p>
            <button onClick={details}>
              Условия доставки <ArrowUpRight size={17} />
            </button>
          </div>
        </div>
        <nav aria-label="Разделы меню">
          {sections.map((s) => (
            <a href={"/sections/" + s.slug} key={s.id}>
              {s.title}
            </a>
          ))}
        </nav>
        <div className="end-line">
          <span>© {c.name}, Тюмень</span>
          <a href="/account">Личный кабинет</a>
          {c.policy && (
            <button onClick={details}>Политика обработки данных</button>
          )}
          <a className="up" href="#top" aria-label="Наверх">
            <ArrowUp size={21} />
          </a>
        </div>
      </div>
    </footer>
  );
});
