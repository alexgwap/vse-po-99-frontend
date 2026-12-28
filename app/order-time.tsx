"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, ChevronLeft, ChevronRight, Zap } from "lucide-react";
import { canSchedule, local, schedule, type Conditions } from "./core";
import { Dialog } from "./ui";

const shortDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const week = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
function dayName(day: string, now: number) {
  if (day === local(now).slice(0, 10)) return "Сегодня";
  if (day === local(now + 86400000).slice(0, 10)) return "Завтра";
  return week[new Date(day).getUTCDay()];
}
function period(time: string) {
  return time < "12:00" ? "Утро" : time < "18:00" ? "День" : "Вечер";
}

export function OrderTime({
  conditions,
  initial,
  onChange,
}: {
  conditions: Conditions;
  initial: string;
  onChange: () => void;
}) {
  const [now, tick] = useState(Date.now);
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const [part, setPart] = useState("");
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const refresh = () => tick(Date.now());
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const days = useMemo(
    () => schedule(conditions, now, value),
    [conditions, now, value],
  );
  const active = days.find((d) => d.day === day) ?? days[0];
  const periods: string[] = [...new Set(active?.times.map(period))];
  const current = periods.includes(part) ? part : periods[0];
  useEffect(() => {
    strip.current
      ?.querySelector("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open, active?.day]);
  function choose(next: string) {
    const stamp = Date.now();
    tick(stamp);
    if (next && !canSchedule(conditions, next, stamp)) return;
    setValue(next);
    setOpen(false);
    onChange();
  }
  const [date, time] = value.split("T");
  const invalid = value && !canSchedule(conditions, value, now);
  return (
    <section className="order-time" aria-label="Время получения">
      <input type="hidden" name="desired" value={value} />
      <div>
        <strong>Время получения</strong> <span>· Тюмень</span>
      </div>
      <div className="time-modes">
        {!conditions.preorder_only && (
          <button
            type="button"
            aria-pressed={!value}
            onClick={() => choose("")}
          >
            <Zap size={19} />
            Как можно скорее
          </button>
        )}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-pressed={!!value}
          disabled={!days.length}
          onClick={() => {
            tick(Date.now());
            setDay(date);
            setPart(time ? period(time) : "");
            setOpen(true);
          }}
        >
          <CalendarClock size={20} />
          {value
            ? shortDate.format(new Date(date)) + ", " + time
            : conditions.preorder_only
              ? "Выбрать дату и время"
              : "Ко времени"}
        </button>
      </div>
      {!days.length ? (
        <span role="status">Нет доступного времени для предзаказа</span>
      ) : invalid ? (
        <span role="alert">Это время уже недоступно. Выберите другое.</span>
      ) : null}
      {open &&
        createPortal(
          <Dialog title="Дата и время" close={() => setOpen(false)}>
            {active ? (
              <div className="time-picker">
                <div className="row">
                  <strong>День получения</strong>
                  <div className="time-arrows">
                    {[-1, 1].map((dir) => (
                      <button
                        type="button"
                        key={dir}
                        aria-label={
                          dir < 0 ? "Предыдущие даты" : "Следующие даты"
                        }
                        onClick={() => {
                          const el = strip.current!;
                          el.scrollBy({ left: dir * (el.clientWidth - 60) });
                        }}
                      >
                        {dir < 0 ? <ChevronLeft /> : <ChevronRight />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="time-days" ref={strip}>
                  {days.map((d) => (
                    <button
                      type="button"
                      key={d.day}
                      aria-pressed={d === active}
                      onClick={() => {
                        setDay(d.day);
                        setPart("");
                      }}
                    >
                      <span>{dayName(d.day, now)}</span>
                      {shortDate.format(new Date(d.day))}
                    </button>
                  ))}
                </div>
                <div>
                  <strong>Время по Тюмени</strong> ·{" "}
                  {shortDate.format(new Date(active.day))}
                </div>
                <div className="time-periods">
                  {periods.map((p) => (
                    <button
                      type="button"
                      key={p}
                      aria-pressed={current === p}
                      onClick={() => setPart(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div className="time-slots" key={active.day + current}>
                  {active.times
                    .filter((t) => period(t) === current)
                    .map((t) => {
                      const slot = active.day + "T" + t;
                      return (
                        <button
                          type="button"
                          key={t}
                          aria-pressed={value === slot}
                          onClick={() => choose(slot)}
                        >
                          {t}
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : (
              <p>Нет доступного времени для предзаказа</p>
            )}
          </Dialog>,
          document.body,
        )}
    </section>
  );
}
