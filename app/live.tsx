"use client";
import { Choice } from "./choice";
import { useEffect, useRef, useState } from "react";
import { request, error, type S } from "./core";
import { Options } from "./ui";
export type Pref = S["PreferencesSchema"];
export const screens = {
  operator: "Оператор",
  kitchen: "Кухня",
  delivery: "Доставка",
};
export const events = {
  created: "Новый заказ",
  confirm: "Согласован",
  cook: "Готовится",
  ready: "Готов",
  dispatch: "В пути",
  complete: "Доставлен",
  issue: "Выдан",
  cancel: "Отмена",
  edit: "Изменён",
};
type EventName = keyof typeof events;
function chime(ctx: AudioContext) {
  if (ctx.state !== "running") throw Error("Разрешите звук");
  for (const [i, hz] of [587, 880].entries()) {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.14;
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.17, t + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    tone.connect(gain).connect(ctx.destination);
    tone.start(t);
    tone.stop(t + 0.7);
  }
}
export function useLive(user: string, pref: Pref, refresh: () => void) {
  const audio = useRef<AudioContext | null>(null),
    [ready, set] = useState(false),
    [link, connect] = useState("Подключение…"),
    [notice, notify] = useState(""),
    [marked, mark] = useState<string[]>([]),
    [counts, update] = useState<Record<string, number>>({}),
    [last, time] = useState("");
  const options = useRef(pref),
    reload = useRef(refresh);
  useEffect(() => {
    options.current = pref;
    reload.current = refresh;
  });
  async function activate() {
    try {
      const ctx = (audio.current ??= new AudioContext());
      ctx.onstatechange = () => set(ctx.state === "running");
      await ctx.resume();
      chime(ctx);
      set(true);
      return true;
    } catch {
      set(false);
      notify(
        "Браузер блокирует звук. Разрешите его для сайта и нажмите «Включить звук».",
      );
      return false;
    }
  }
  useEffect(() => {
    let alive = true,
      source: EventSource,
      retry: ReturnType<typeof setTimeout>,
      delay = 1500,
      connected = false,
      gap = false,
      seq = 0;
    const versions = new Map<string, number>(),
      seen = new Set<string>();
    let previous: Map<string, EventName> | undefined;
    const key = "signals:" + user;
    async function signal(ids: string[]) {
      if (!options.current.sound || audio.current?.state !== "running") return;
      try {
        await navigator.locks.request(key, () => {
          if (
            !alive ||
            !options.current.sound ||
            audio.current?.state !== "running"
          )
            return;
          const history: string[] = JSON.parse(
            localStorage.getItem(key) || "[]",
          );
          if (ids.every((id) => history.includes(id))) return;
          chime(audio.current);
          localStorage.setItem(
            key,
            JSON.stringify([...history, ...ids].slice(-1500)),
          );
        });
      } catch {
        notify(
          "Не удалось воспроизвести сигнал. Проверьте звук и доступ к хранилищу сайта.",
        );
        set(false);
      }
    }
    function announce(rows: [string, EventName][], eventId?: string) {
      if (!rows.length) return;
      mark((old) =>
        [...new Set([...rows.map(([id]) => id), ...old])].slice(0, 100),
      );
      const enabled = rows.filter(([, a]) =>
        options.current.notifications.includes(a),
      );
      if (enabled.length) {
        notify(
          enabled.length === 1
            ? events[enabled[0][1]]
            : "Новых событий · " + enabled.length,
        );
        void signal(
          enabled.map(([id, a]) =>
            a === "edit" && eventId ? eventId : id + ":" + a,
          ),
        );
      }
    }
    async function snapshot(full = true) {
      const n = ++seq;
      try {
        const totals = await request<Record<string, number>>("/staff/counts");
        if (!alive || n !== seq) return;
        if (connected) connect("На связи");
        update(totals);
        time(
          new Date().toLocaleTimeString("ru-RU", {
            timeZone: "Asia/Yekaterinburg",
          }),
        );
        if (!full && previous && !gap) return;
        const now = new Map<string, EventName>();
        let offset = 0;
        do {
          const page = await request<S["QueueResponse"]>(
            "/staff/queues/operator?group=active&limit=100&offset=" + offset,
          );
          if (!alive || n !== seq) return;
          for (const x of page.items) {
            const a = (
              {
                pending: "created",
                confirmed: "confirm",
                ready: "ready",
              } as Record<string, EventName>
            )[x.status];
            if (a) now.set(x.id, a);
          }
          offset += page.items.length;
          if (!page.items.length || offset >= page.total) break;
        } while (alive);
        if (previous && gap)
          announce([...now].filter(([id, a]) => previous!.get(id) !== a));
        previous = now;
        gap = !connected;
      } catch {
        if (alive && n === seq) {
          gap = true;
          connect("Данные устарели");
        }
      }
    }
    let deferred: ReturnType<typeof setTimeout>;
    function sync(full = true) {
      clearTimeout(deferred);
      deferred = setTimeout(
        () => {
          reload.current();
          void snapshot(full);
        },
        full ? 0 : 250,
      );
    }
    function open() {
      source = new EventSource("/api/v1/events", { withCredentials: true });
      source.addEventListener("sync", (e) => {
        connected = true;
        delay = 1500;
        connect("На связи");
        try {
          update(JSON.parse(e.data));
        } catch {}
        sync();
      });
      source.addEventListener("order", (e) => {
        try {
          const x = JSON.parse(e.data);
          if (
            x.schema !== 1 ||
            !x.id ||
            !x.ticket ||
            !Number.isInteger(x.version) ||
            seen.has(x.id) ||
            (versions.get(x.ticket) || 0) >= x.version
          )
            return;
          if (seen.size > 5000) seen.clear();
          seen.add(x.id);
          versions.set(x.ticket, x.version);
          if (Object.hasOwn(events, x.action))
            announce([[x.ticket, x.action]], x.id);
          if (previous) {
            if (["created", "confirm", "ready"].includes(x.action))
              previous.set(x.ticket, x.action);
            else if (!["claim", "release", "missed", "edit"].includes(x.action))
              previous.delete(x.ticket);
          }
          sync(false);
        } catch {
          sync();
        }
      });
      source.onerror = () => {
        source.close();
        if (!alive) return;
        gap = true;
        connected = false;
        connect("Нет потока · опрос");
        sync();
        retry = setTimeout(open, delay);
        delay = Math.min(30000, delay * 2);
      };
    }
    const visible = () => {
      if (!document.hidden) {
        gap = true;
        sync();
      }
    };
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(() => {
      if (!connected || gap) sync();
    }, 8000);
    open();
    return () => {
      alive = false;
      clearTimeout(deferred);
      source.close();
      clearTimeout(retry);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
      audio.current?.close();
      audio.current = null;
    };
  }, [user]);
  return {
    user,
    ready,
    link,
    notice,
    notify,
    marked,
    mark,
    counts,
    last,
    activate,
  };
}
export function Settings({
  pref,
  save,
  live,
}: {
  pref: Pref;
  save: (p: Pref) => void;
  live: ReturnType<typeof useLive>;
}) {
  const [busy, wait] = useState(false);
  const channel = "prefs:" + live.user;
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (e.key === channel && e.newValue) save(JSON.parse(e.newValue));
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [channel, save]);
  async function put(p: Partial<Pref>) {
    wait(true);
    try {
      const next = await request<Pref>("/me/preferences", "PUT", {
        ...pref,
        ...p,
      });
      save(next);
      localStorage.setItem(channel, JSON.stringify(next));
    } catch (e) {
      live.notify(error(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="bar">
        <small role="status">
          {live.link} · {live.last || "—"}
        </small>
        <small>
          {!pref.sound
            ? "Звук выключен"
            : live.ready
              ? "Звук включён"
              : "Звук ожидает разрешения"}
        </small>
        <button
          disabled={busy}
          onClick={async () => {
            if (pref.sound && live.ready) await put({ sound: false });
            else if (await live.activate()) await put({ sound: true });
          }}
        >
          {pref.sound && live.ready ? "Выключить звук" : "Включить звук"}
        </button>
        <button onClick={live.activate}>Проверить звук</button>
      </div>
      <details>
        <summary>Настройки уведомлений</summary>
        <fieldset disabled={busy}>
          <label>
            Стартовый экран
            <Choice
              value={pref.workspace}
              onChange={(e) =>
                put({ workspace: e.target.value as Pref["workspace"] })
              }
            >
              <Options values={screens} />
            </Choice>
          </label>
          <div className="bar">
            {(Object.keys(events) as EventName[]).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={pref.notifications.includes(k)}
                  onChange={(e) =>
                    put({
                      notifications: e.target.checked
                        ? [...pref.notifications, k]
                        : pref.notifications.filter((x) => x !== k),
                    })
                  }
                />
                {events[k]}
              </label>
            ))}
          </div>
          <small>
            Сигналы работают при открытой вкладке, пока браузер активен.
          </small>
        </fieldset>
      </details>
      {live.notice && (
        <div role="status">
          <button
            className="notice"
            onClick={() => {
              live.notify("");
              live.mark([]);
            }}
          >
            {live.notice} · Скрыть
          </button>
        </div>
      )}
    </>
  );
}
