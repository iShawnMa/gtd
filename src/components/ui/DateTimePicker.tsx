"use client";

import { useEffect, useRef, useState } from "react";
import { pad2, parseLocal, toLocalInput } from "@/lib/time";
import { MONTH_LABELS, WEEKDAY_INITIALS, formatMonthDayTime } from "@/lib/i18n";
import { useI18n } from "../I18nProvider";

interface Props {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  invalid?: boolean;
  ariaLabel?: string;
}

export function DateTimePicker({
  value,
  onChange,
  placeholder,
  allowClear = true,
  invalid = false,
  ariaLabel,
}: Props) {
  const { locale, t } = useI18n();
  const weekdays = WEEKDAY_INITIALS[locale];
  const months = MONTH_LABELS[locale];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [viewMonth, setViewMonth] = useState(() => {
    const d = parseLocal(value) ?? new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // 与面板 CSS 的实际尺寸对齐（w-[360px]）；高度先给估计值，挂载后按实测修正
  const PANEL_W = 360;
  const PANEL_H = 340;

  const base = parseLocal(value) ?? new Date();
  const selectedKey = value ? value.slice(0, 10) : null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function calcPos(rect: DOMRect, W: number, H: number) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.left;
    if (left + W > vw - 8) left = rect.right - W;
    left = Math.max(8, Math.min(left, vw - W - 8));

    const below = rect.bottom + 8;
    const above = rect.top - H - 6;
    let top: number;
    if (below + H <= vh - 8) top = below;
    else if (above >= 8) top = above;
    else top = Math.max(8, Math.min(below, vh - H - 8));

    return { left, top };
  }

  function place() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const H = popRef.current?.offsetHeight || PANEL_H;
    setPos(calcPos(rect, PANEL_W, H));
  }

  useEffect(() => {
    if (!open) return;
    place();
    const ro = new ResizeObserver(place);
    if (popRef.current) ro.observe(popRef.current);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function openPanel() {
    const d = parseLocal(value) ?? new Date();
    setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    // 先按估计宽高同步算好位置再打开，避免首帧闪现到左上角
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setPos(calcPos(rect, PANEL_W, PANEL_H));
    setOpen(true);
  }

  function commit(day: number) {
    const d = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth(),
      day,
      base.getHours(),
      base.getMinutes(),
    );
    onChange(toLocalInput(d));
  }

  function commitTime(hour: number, minute: number) {
    const d = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      hour,
      minute,
    );
    onChange(toLocalInput(d));
  }

  const firstDay = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(
    viewMonth.getFullYear(),
    viewMonth.getMonth() + 1,
    0,
  ).getDate();

  const label = value
    ? formatMonthDayTime(value, locale)
    : placeholder ?? t("date.unset");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel ?? t("date.pick")}
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[19.5px] transition ${
          invalid
            ? "border-danger/60 bg-danger-soft/40 text-danger"
            : "border-line bg-panel text-ink hover:border-accent/40"
        }`}
      >
        <span className={value ? "num" : "text-faint"}>{label}</span>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden className="shrink-0 opacity-50">
          <rect x="2.5" y="3.5" width="11" height="10" rx="2" stroke="currentColor" fill="none" />
          <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke="currentColor" />
        </svg>
      </button>

      {open && pos && (
        <div
          ref={popRef}
          style={{ left: pos.left, top: pos.top }}
          className="fixed z-50 w-[360px] rounded-xl border border-line bg-panel p-3 shadow-[0_16px_40px_-12px_rgba(24,24,24,0.28)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label={t("date.prevMonth")}
              onClick={() =>
                setViewMonth(
                  new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1),
                )
              }
              className="rounded px-2 py-1 text-muted hover:bg-paper"
            >
              ‹
            </button>
            <span className="num text-[19.5px] font-medium">
              {viewMonth.getFullYear()} {months[viewMonth.getMonth()]}
            </span>
            <button
              type="button"
              aria-label={t("date.nextMonth")}
              onClick={() =>
                setViewMonth(
                  new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1),
                )
              }
              className="rounded px-2 py-1 text-muted hover:bg-paper"
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center">
            {weekdays.map((w, i) => (
              <span key={i} className="pb-1 text-[16.5px] text-faint">
                {w}
              </span>
            ))}
            {Array.from({ length: offset }).map((_, i) => (
              <span key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const key = `${viewMonth.getFullYear()}-${pad2(
                viewMonth.getMonth() + 1,
              )}-${pad2(day)}`;
              const isSelected = key === selectedKey;
              const isToday = key === toLocalInput(new Date()).slice(0, 10);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => commit(day)}
                  className={`num mx-auto h-10 w-10 rounded-md text-[18px] transition ${
                    isSelected
                      ? "bg-accent text-white"
                      : isToday
                        ? "bg-accent-soft text-accent"
                        : "text-ink-soft hover:bg-paper"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-softline pt-3">
            <span className="text-[16.5px] text-muted">{t("date.time")}</span>
            <select
              aria-label={t("date.hour")}
              value={base.getHours()}
              onChange={(e) => commitTime(Number(e.target.value), base.getMinutes())}
              className="num rounded-md border border-line bg-panel px-1.5 py-1 text-[18px]"
            >
              {Array.from({ length: 24 }).map((_, h) => (
                <option key={h} value={h}>
                  {pad2(h)}
                </option>
              ))}
            </select>
            <span className="text-faint">:</span>
            <select
              aria-label={t("date.minute")}
              value={base.getMinutes()}
              onChange={(e) => commitTime(base.getHours(), Number(e.target.value))}
              className="num rounded-md border border-line bg-panel px-1.5 py-1 text-[18px]"
            >
              {Array.from({ length: 60 }).map((_, m) => (
                <option key={m} value={m}>
                  {pad2(m)}
                </option>
              ))}
            </select>
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => onChange(toLocalInput(new Date()))}
                className="rounded px-2 py-1 text-[16.5px] text-muted hover:bg-paper"
              >
                {t("date.now")}
              </button>
              {allowClear && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                  className="rounded px-2 py-1 text-[16.5px] text-danger hover:bg-danger-soft"
                >
                  {t("date.clear")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
