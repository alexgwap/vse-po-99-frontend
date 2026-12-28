"use client";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type Props = Pick<
  ComponentProps<"select">,
  | "aria-label"
  | "name"
  | "required"
  | "value"
  | "defaultValue"
  | "disabled"
  | "onChange"
  | "children"
>;

// Keep the real form control for validation, reset, change events and FormData.
export function Choice(props: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const native = useRef<HTMLSelectElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [active, highlight] = useState<number | null>(null);
  const [invalid, warn] = useState(false);
  const query = useRef({ text: "", at: 0 });
  const expanded = active !== null;
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [options, setOptions] = useState<
    Pick<
      HTMLOptionElement,
      "index" | "label" | "value" | "disabled" | "selected"
    >[]
  >([]);
  const [caption, setCaption] = useState("");
  const label = props["aria-label"];

  useLayoutEffect(() => {
    const field = native.current!;
    const button = trigger.current!;
    setText(field.selectedOptions[0]?.label ?? "");
    setHost(button.closest("dialog") ?? document.body);
    setCaption(
      button.labels?.[0]?.firstChild?.textContent?.trim() || "Варианты",
    );
    if (expanded)
      setOptions(
        Array.from(
          field.options,
          ({ index, label, value, disabled, selected }) => ({
            index,
            label,
            value,
            disabled,
            selected,
          }),
        ),
      );
  }, [props.children, props.value, expanded]);
  useLayoutEffect(() => {
    const field = native.current!;
    const form = field.form;
    function reset() {
      setTimeout(() => {
        if (field.isConnected) {
          setText(field.selectedOptions[0]?.label ?? "");
          warn(false);
          highlight(null);
        }
      }, 0);
    }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  useLayoutEffect(() => {
    if (!expanded || !host) return;
    const button = trigger.current!,
      list = menu.current!;
    function place() {
      const box = button.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0,
        left = viewport?.offsetLeft ?? 0;
      const width = viewport?.width ?? window.innerWidth,
        height = viewport?.height ?? window.innerHeight;
      if (box.bottom < top || box.top > top + height) {
        highlight(null);
        return;
      }
      const w = Math.min(width - 20, Math.max(box.width + 16, 250));
      const below = top + height - box.bottom - 16,
        above = box.top - top - 16;
      list.style.width = w + "px";
      list.style.left =
        Math.max(
          left + 10,
          Math.min(box.left + (box.width - w) / 2, left + width - w - 10),
        ) + "px";
      const up = below < Math.min(320, list.scrollHeight + 2) && above > below;
      list.style.maxHeight =
        Math.max(0, Math.min(320, up ? above : below)) + "px";
      list.style.top =
        (up ? box.top - list.offsetHeight - 6 : box.bottom + 6) + "px";
    }
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !button.contains(e.target) &&
        !list.contains(e.target)
      )
        highlight(null);
    }
    place();
    const resize = new ResizeObserver(place);
    resize.observe(button);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
    };
  }, [expanded, host, options]);

  useLayoutEffect(() => {
    const list = menu.current;
    if (active === null || !list) return;
    const row = list.children[active] as HTMLElement | undefined;
    if (!row) return;
    const start = row.offsetTop - 6,
      end = row.offsetTop + row.offsetHeight + 6;
    if (start < list.scrollTop) list.scrollTop = start;
    else if (end > list.scrollTop + list.clientHeight)
      list.scrollTop = end - list.clientHeight;
  }, [active, options]);

  function open() {
    const field = native.current!;
    const index = field.selectedIndex;
    const first = Array.from(field.options).findIndex((o) => !o.disabled);
    if (first < 0) return;
    trigger.current?.focus({ preventScroll: true });
    highlight(index >= 0 && !field.options[index].disabled ? index : first);
  }
  function choose(index: number) {
    const field = native.current!,
      option = field.options[index];
    if (!option || option.disabled || field.matches(":disabled")) return;
    highlight(null);
    warn(false);
    trigger.current?.focus({ preventScroll: true });
    if (field.selectedIndex !== index) {
      field.selectedIndex = index;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.ctrlKey || e.metaKey) return;
    const key = e.key;
    if (key === "Tab") {
      highlight(null);
      return;
    }
    if (key === "Escape" && expanded) {
      e.preventDefault();
      e.stopPropagation();
      highlight(null);
      return;
    }
    if (key === "Enter" || key === " ") {
      e.preventDefault();
      if (active === null) open();
      else choose(active);
      return;
    }
    const field = native.current!;
    const allowed = Array.from(field.options).filter((o) => !o.disabled);
    if (!allowed.length) return;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
      e.preventDefault();
      if (key === "Home" || key === "End") {
        highlight((key === "Home" ? allowed[0] : allowed.at(-1)!).index);
        return;
      }
      if (active === null) {
        open();
        return;
      }
      const next =
        allowed.findIndex((o) => o.index === active) +
        (key === "ArrowDown" ? 1 : -1);
      highlight(allowed[Math.max(0, Math.min(allowed.length - 1, next))].index);
    } else if (key.length === 1 && !e.altKey) {
      e.preventDefault();
      const now = Date.now();
      const prefix =
        (now - query.current.at < 700 ? query.current.text : "") +
        key.toLocaleLowerCase("ru");
      query.current = { text: prefix, at: now };
      const match = allowed.find((o) =>
        o.label.toLocaleLowerCase("ru").startsWith(prefix),
      );
      if (match) highlight(match.index);
    }
  }
  return (
    <span className="choice">
      <button
        ref={trigger}
        type="button"
        className="choice-trigger"
        role="combobox"
        aria-label={label}
        aria-controls={expanded ? id : undefined}
        aria-expanded={expanded}
        aria-haspopup="listbox"
        aria-activedescendant={expanded ? id + "-" + active : undefined}
        aria-required={props.required}
        aria-invalid={invalid}
        disabled={props.disabled}
        onKeyDown={keys}
        onClick={() => (expanded ? highlight(null) : open())}
      >
        <span>{text}</span>
        <ChevronDown size={20} aria-hidden />
      </button>
      <select
        {...props}
        hidden
        tabIndex={-1}
        aria-hidden
        ref={native}
        onChange={(e) => {
          if (props.value === undefined)
            setText(e.currentTarget.selectedOptions[0]?.label ?? "");
          props.onChange?.(e);
        }}
        onInvalid={(e) => {
          e.preventDefault();
          warn(true);
          if (
            e.currentTarget.form?.querySelector(
              "input:invalid, select:invalid, textarea:invalid",
            ) === e.currentTarget
          )
            trigger.current?.focus();
        }}
      />
      {invalid && <small role="alert">Выберите вариант</small>}
      {expanded &&
        host &&
        createPortal(
          <div
            ref={menu}
            className="choice-menu"
            id={id}
            role="listbox"
            aria-label={label || caption}
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((o) => (
              <div
                key={o.value}
                id={id + "-" + o.index}
                role="option"
                aria-selected={o.selected}
                aria-disabled={o.disabled}
                data-active={active === o.index}
                onClick={() => choose(o.index)}
              >
                <span>{o.label}</span>
                {o.selected && <Check size={19} aria-hidden />}
              </div>
            ))}
          </div>,
          host,
        )}
    </span>
  );
}
