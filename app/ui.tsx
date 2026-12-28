"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, LogOut } from "lucide-react";
import { request, error, ApiError, type S } from "./core";
export function useRead<T>(url: string, refresh = 0, interval = 0) {
  const [state, set] = useState<{
    url: string;
    data?: T;
    err?: string;
    code?: number;
  }>({ url: "" });
  const [n, retry] = useState(0);
  useEffect(() => {
    if (!url) return;
    let valid = true,
      t: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await request<T>(url);
        if (valid) set({ url, data });
      } catch (e) {
        if (valid)
          set((s) => ({
            url,
            data:
              s.url === url &&
              !(e instanceof ApiError && [401, 403, 404].includes(e.code))
                ? s.data
                : undefined,
            err: error(e),
            code: e instanceof ApiError ? e.code : 0,
          }));
      }
      if (valid && interval) t = setTimeout(load, interval);
    }
    load();
    return () => {
      valid = false;
      clearTimeout(t);
    };
  }, [url, refresh, interval, n]);
  const value = state.url === url ? state : undefined;
  return {
    code: value?.code,
    data: value?.data,
    feedback: !url ? null : value?.err ? (
      <p role="alert">
        {value.err}{" "}
        <button type="button" onClick={() => retry(n + 1)}>
          Повторить
        </button>
      </p>
    ) : !value ? (
      <p role="status">Загрузка…</p>
    ) : null,
    reload: () => retry((v) => v + 1),
  };
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const from = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (from instanceof HTMLElement && from.isConnected)
        from.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [title]);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="row cap">
          <h2>{title}</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Photo({
  src,
  alt,
  first = false,
}: {
  src?: string | null;
  alt: string;
  first?: boolean;
}) {
  const [broken, set] = useState("");
  return src && broken !== src ? (
    <img
      width={640}
      height={480}
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : "auto"}
      src={src}
      alt={alt}
      onError={() => set(src)}
    />
  ) : null;
}
export function Parts({ items }: { items: S["KitchenItemResponse"][] }) {
  return (
    <>
      {items.map((i, n) => (
        <div key={n}>
          <strong>
            {i.quantity} × {i.name}
          </strong>
          {i.parts.map((x) => (
            <small key={x.id}>
              {x.name} × {x.quantity}
            </small>
          ))}
        </div>
      ))}
    </>
  );
}
export function Form({
  children,
  submit,
  label = "Сохранить",
  disabled = false,
  variant = "primary",
  cancel,
  cancelLabel = "Отмена",
}: {
  children: ReactNode;
  submit: (v: Record<string, string>, button: string) => Promise<unknown>;
  label?: string;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  cancel?: () => void;
  cancelLabel?: string;
}) {
  const [busy, set] = useState(false),
    [message, notify] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        set(true);
        notify("");
        try {
          const result = await submit(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ||
              "",
          );
          if (typeof result === "string") notify(result);
        } catch (e) {
          notify(error(e));
        } finally {
          set(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        {children}
        {message && <p role="alert">{message}</p>}
        {cancel ? (
          <div className="form-actions">
            <button className={variant}>{busy ? "Подождите…" : label}</button>
            <button
              type="button"
              className="secondary"
              onClick={cancel}
            >
              {cancelLabel}
            </button>
          </div>
        ) : (
          <button className={variant}>
            {busy ? "Подождите…" : label}
          </button>
        )}
      </fieldset>
    </form>
  );
}
export function Logout({
  redirect = "/",
  label = "Выйти",
  className = "",
}: {
  redirect?: string;
  label?: string;
  className?: string;
}) {
  const [busy, wait] = useState(false),
    [failure, fail] = useState("");
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          wait(true);
          fail("");
          try {
            await request("/auth/logout", "POST");
            localStorage.removeItem("lastOrder");
            location.assign(redirect);
          } catch (e) {
            fail(error(e));
            wait(false);
          }
        }}
      >
        <LogOut size={18} aria-hidden="true" />
        {busy ? "Выходим…" : label}
      </button>
      {failure && <span role="alert">{failure}</span>}
    </>
  );
}
export function Options({ values }: { values: Record<string, string> }) {
  return Object.entries(values).map(([v, t]) => (
    <option value={v} key={v}>
      {t}
    </option>
  ));
}
export function Pager({
  offset,
  total,
  change,
  limit = 24,
}: {
  offset: number;
  total: number;
  change: (n: number) => void;
  limit?: number;
}) {
  return (
    <div className="bar">
      {offset > 0 && (
        <button
          type="button"
          onClick={() => change(Math.max(0, offset - limit))}
        >
          Назад
        </button>
      )}
      {offset + limit < total && (
        <button type="button" onClick={() => change(offset + limit)}>
          Дальше
        </button>
      )}
    </div>
  );
}
