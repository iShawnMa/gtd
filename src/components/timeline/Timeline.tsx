"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Task, TaskList } from "@/lib/types";
import { buildDay, type DayRow } from "@/lib/layout";
import { computeMetrics, type Viewport } from "@/lib/metrics";
import { DAY_MIN, fmtDur, fmtHM, minuteGap, weekdayName } from "@/lib/time";
import { taskTitle } from "@/lib/task-title";
import {
  DEFAULT_LIST_COLOR,
  NOW_COLOR,
  NOW_EDGE,
  NOW_INK,
  TASK_HUES,
  hueMapOf,
  withAlpha,
} from "@/lib/color";
import { MetricsBar } from "./MetricsBar";
import { Insights } from "./Insights";
import { useI18n } from "../I18nProvider";

const PAD_TOP = 20;
const STRIP_H = 200;

/** 视窗预设：全天 / 计划范围±30m / 当前±2h / 手动框选 */
type ZoomMode = "day" | "planned" | "now" | "custom";
const NOW_SPAN = 240;
const PLAN_PAD = 30;

interface Props {
  dayKey: string;
  todayKey: string;
  tasks: Task[];
  lists: TaskList[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreateAt: (minute: number, title?: string) => void;
  compact?: boolean;
  statsOpen?: boolean;
}

function tickStep(span: number, pxPerMin: number) {
  const base = span > 480 ? 60 : span > 180 ? 30 : span > 60 ? 15 : 5;
  const pairs: { major: number; minor: number }[] = [
    { major: 15, minor: 5 },
    { major: 30, minor: 10 },
    { major: 60, minor: 15 },
    { major: 120, minor: 30 },
    { major: 180, minor: 60 },
    { major: 240, minor: 60 },
    { major: 360, minor: 120 },
  ];
  // 主刻度间距至少 48px，避免字号放大后标签互相压住
  return pairs.find((p) => p.major >= base && p.major * pxPerMin >= 48) ?? pairs[pairs.length - 1];
}

export function Timeline({
  dayKey,
  todayKey,
  tasks,
  lists,
  selectedId,
  onSelect,
  onCreateAt,
  compact = false,
  statsOpen = false,
}: Props) {
  const { locale, t } = useI18n();
  const [vpState, setVpState] = useState<{ day: string; mode: ZoomMode; start: number; span: number }>({
    day: "",
    mode: "now",
    start: 0,
    span: NOW_SPAN,
  });
  const [width, setWidth] = useState(0);
  const [preview, setPreview] = useState<{ from: number; to: number } | null>(null);
  const [hover, setHover] = useState<{ task: Task; left: number; top: number } | null>(null);
  const [nowMin, setNowMin] = useState<number | null>(null);

  const rulerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const vpRef = useRef<Viewport>({ start: 0, span: DAY_MIN });

  const layout = useMemo(() => buildDay(tasks, dayKey), [tasks, dayKey]);
  const mode: ZoomMode = vpState.day === dayKey ? vpState.mode : "now";

  // 视窗按预设派生：全天 / 计划范围±30m / 当前时间居中±2h；手动框选时用自定义范围
  const viewport = useMemo<Viewport>(() => {
    if (vpState.day === dayKey && mode === "custom") {
      return { start: vpState.start, span: vpState.span };
    }
    if (mode === "day") return { start: 0, span: DAY_MIN };

    if (mode === "planned") {
      let from = Infinity;
      let to = -Infinity;
      for (const r of layout.rows) {
        if (r.planned) {
          from = Math.min(from, r.planned.start);
          to = Math.max(to, r.planned.end);
        }
        if (r.point !== null) {
          from = Math.min(from, r.point);
          to = Math.max(to, r.point + 15);
        }
      }
      if (Number.isFinite(from) && Number.isFinite(to)) {
        const start = Math.max(0, from - PLAN_PAD);
        const end = Math.min(DAY_MIN, to + PLAN_PAD);
        return { start, span: Math.max(60, end - start) };
      }
      // 当天没有计划任务时，退回到当前时间视窗
    }

    const center = dayKey === todayKey ? (nowMin ?? 12 * 60) : 12 * 60;
    const start = Math.min(Math.max(0, center - NOW_SPAN / 2), DAY_MIN - NOW_SPAN);
    return { start, span: NOW_SPAN };
  }, [vpState, mode, dayKey, todayKey, layout.rows, nowMin]);

  useEffect(() => {
    vpRef.current = viewport;
  }, [viewport]);

  // 框选放大 → 自定义范围
  const setViewport = (v: Viewport) =>
    setVpState({ day: dayKey, mode: "custom", start: v.start, span: v.span });

  const setMode = (m: Exclude<ZoomMode, "custom">) =>
    setVpState({ day: dayKey, mode: m, start: vpState.start, span: vpState.span });


  // 视窗宽度测量
  useEffect(() => {
    const ruler = rulerRef.current;
    if (!ruler) return;
    const measure = () => setWidth(ruler.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ruler);
    return () => ro.disconnect();
  }, []);

  // 当前时间
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60);
    };
    tick();
    const timer = setInterval(tick, 30000);
    return () => clearInterval(timer);
  }, []);

  const metrics = useMemo(() => computeMetrics(layout, viewport), [layout, viewport]);
  const hues = useMemo(() => hueMapOf(tasks), [tasks]);

  const colorOf = (task: Task) => {
    const list = lists.find((l) => l.id === task.listId);
    return list?.color ?? DEFAULT_LIST_COLOR;
  };

  const pxPerMin = width / viewport.span;
  const x = (min: number) => (min - viewport.start) * pxPerMin;

  const zoomed = viewport.span < DAY_MIN - 1;

  function minAt(clientX: number): number {
    const el = plotRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const vp = vpRef.current;
    return vp.start + ratio * vp.span;
  }

  function showHover(task: Task, clientX: number, clientY: number) {
    const left = Math.min(clientX + 14, window.innerWidth - 250);
    const top = Math.min(clientY + 14, window.innerHeight - 170);
    setHover({ task, left, top });
  }

  function handlePointerDown(e: ReactPointerEvent) {
    if (e.button !== 0) return;
    const startX = e.clientX;
    let dragging = false;
    const startMin = minAt(startX);

    const onMove = (ev: PointerEvent) => {
      if (!dragging && Math.abs(ev.clientX - startX) < 5) return;
      dragging = true;
      const a = Math.min(startMin, minAt(ev.clientX));
      const b = Math.max(startMin, minAt(ev.clientX));
      setPreview({ from: a, to: b });
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (dragging) {
        const rawA = Math.min(startMin, minAt(ev.clientX));
        const rawB = Math.max(startMin, minAt(ev.clientX));
        // 吸附到 15 分钟，避免出现 03:07 这类脏边界
        let a = Math.floor(rawA / 15) * 15;
        let b = Math.ceil(rawB / 15) * 15;
        if (b - a < 30) b = a + 30;
        if (b > DAY_MIN) {
          b = DAY_MIN;
          a = Math.max(0, b - 30);
        }
        if (b - a >= 10) {
          const vp = vpRef.current;
          if (vp.span - (b - a) > 0.5) {
            setViewport({ start: a, span: b - a });
            suppressClick.current = true;
            window.setTimeout(() => {
              suppressClick.current = false;
            }, 80);
          }
        }
      }
      setPreview(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  const ticks = useMemo(() => {
    const pxPerMin = width > 0 ? width / viewport.span : 1;
    const { major, minor } = tickStep(viewport.span, pxPerMin);
    const first = Math.ceil(viewport.start / minor) * minor;
    const out: { min: number; major: boolean }[] = [];
    for (let m = first; m <= viewport.start + viewport.span + 0.001; m += minor) {
      out.push({ min: m, major: Math.abs(m % major) < 0.001 });
    }
    return out;
  }, [viewport, width]);

  const conflictSegs = useMemo(() => {
    const vp = viewport;
    const evs: { t: number; d: number }[] = [];
    for (const r of layout.rows) {
      if (!r.planned) continue;
      const s = Math.max(r.planned.start, vp.start);
      const e = Math.min(r.planned.end, vp.start + vp.span);
      if (e > s) evs.push({ t: s, d: 1 }, { t: e, d: -1 });
    }
    evs.sort((a, b) => (a.t === b.t ? a.d - b.d : a.t - b.t));
    let active = 0;
    let prev: number | null = null;
    let openAt: number | null = null;
    const out: { start: number; end: number }[] = [];
    for (const ev of evs) {
      if (prev !== null && active >= 2) {
        if (openAt === null) openAt = prev;
      } else if (openAt !== null && prev !== null) {
        out.push({ start: openAt, end: prev });
        openAt = null;
      }
      active = Math.max(0, active + ev.d);
      prev = ev.t;
    }
    if (openAt !== null && prev !== null) out.push({ start: openAt, end: prev });
    return out;
  }, [layout, viewport]);

  const chips: { task: Task; minute: number; row: number; left: number; w: number }[] = [];
  {
    const rowsFree: { from: number; to: number }[][] = [[], [], []];
    for (const p of layout.points) {
      const w = Math.min(340, 112 + taskTitle(p.task.title, locale).length * 19);
      let left = x(p.minute) + 7;
      if (left + w > width - 6) left = x(p.minute) - w - 7;
      let row = -1;
      for (let r = 0; r < 3; r += 1) {
        const span = { from: left - 2, to: left + w + 2 };
        if (!rowsFree[r].some((t) => span.from < t.to && t.from < span.to)) {
          row = r;
          break;
        }
      }
      if (row === -1) row = 2;
      rowsFree[row].push({ from: left, to: left + w });
      chips.push({ task: p.task, minute: p.minute, row, left, w });
    }
  }

  const laneRows = layout.rows.filter((r) => r.planned || r.actual);
  const showPoints = chips.length > 0;
  const rowH = 78;
  const barH = 56;
  const nowVisible =
    nowMin !== null &&
    dayKey === todayKey &&
    nowMin >= viewport.start &&
    nowMin <= viewport.start + viewport.span;

  // 只有"今天"才有当前时刻。
  // 未完成 & 已经到点（含正在进行、以及时间已过去）的任务统一用桃红标示欠账。
  const nowTick = dayKey === todayKey ? nowMin : null;
  const startedBy = (start: number | null | undefined) =>
    nowTick !== null && start !== null && start !== undefined && nowTick >= start;
  const isPending = (row: DayRow) =>
    row.task.status !== "done" &&
    (startedBy(row.planned?.start) ||
      startedBy(row.actual?.start) ||
      (row.point !== null && startedBy(row.point)));

  const rangeLabel =
    mode === "day"
      ? t("timeline.range.badge")
      : `${fmtHM(viewport.start)}–${fmtHM(viewport.start + viewport.span)} · ${fmtDur(viewport.span)}`;

  const presets: {
    key: Exclude<ZoomMode, "custom">;
    labelKey: string;
    shortKey: string;
    hintKey: string;
  }[] = [
    {
      key: "day",
      labelKey: "timeline.range.day",
      shortKey: "timeline.range.dayShort",
      hintKey: "timeline.range.dayHint",
    },
    {
      key: "planned",
      labelKey: "timeline.range.planned",
      shortKey: "timeline.range.plannedShort",
      hintKey: "timeline.range.plannedHint",
    },
    {
      key: "now",
      labelKey: "timeline.range.now",
      shortKey: "timeline.range.nowShort",
      hintKey: "timeline.range.nowHint",
    },
  ];

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col border-l border-line bg-panel">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-softline px-5 py-2.5">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2 className="text-[19.5px] font-semibold">{t("timeline.title")}</h2>
          <span className="num rounded-full bg-paper px-2 py-0.5 text-[16.5px] text-ink-soft">
            {rangeLabel}
          </span>
          <span className="hidden truncate text-[16.5px] text-faint lg:inline">
            {t("timeline.subtitle", { weekday: weekdayName(dayKey, locale) })}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-paper/70 p-0.5">
          {presets.map((p) => {
            const active = mode === p.key;
            return (
              <button
                key={p.key}
                type="button"
                title={t(p.hintKey)}
                aria-label={t("timeline.preset", { label: t(p.labelKey) })}
                aria-pressed={active}
                onClick={() => setMode(p.key)}
                className={`rounded-full px-2.5 py-1 text-[15.5px] transition ${
                  active ? "bg-accent text-white" : "text-ink-soft hover:text-ink"
                }`}
              >
                {t(p.shortKey)}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={rulerRef}
        className={`relative flex select-none ${compact ? "min-h-0 flex-1 flex-col" : "shrink-0 flex-col"}`}
        onPointerDown={handlePointerDown}
      >
        {/* 标尺 */}
        <div className="relative h-8 shrink-0 border-b border-softline bg-panel">
          {width > 0 &&
            ticks
              .filter((t) => t.major)
              .map((t) => {
                const pos = x(t.min);
                const nearStart = pos < 20;
                const nearEnd = pos > width - 20;
                const text =
                  viewport.span > 480 ? fmtHM(t.min).slice(0, 2) : fmtHM(t.min);
                return (
                  <span
                    key={`lbl-${t.min}`}
                    className="num absolute top-1.5 text-[15px] text-faint"
                    style={{
                      left: pos,
                      transform: nearStart
                        ? "translateX(0)"
                        : nearEnd
                          ? "translateX(-100%)"
                          : "translateX(-50%)",
                    }}
                  >
                    {text}
                  </span>
                );
              })}
        </div>

        {/* 图区 */}
        <div
          ref={scrollRef}
          className={`thin-scroll relative overflow-y-auto overflow-x-hidden ${compact ? "min-h-0 flex-1" : ""}`}
          style={compact ? undefined : { maxHeight: "62vh" }}
        >
          <div
            ref={plotRef}
            className="relative w-full"
            style={{
              height:
                PAD_TOP + layout.laneCount * rowH + (showPoints ? STRIP_H + 24 : 24),
            }}
          >
            {/* 网格线 */}
            {width > 0 &&
              ticks.map((t) => (
                <div
                  key={`grid-${t.min}`}
                  className="pointer-events-none absolute top-0 bottom-0"
                  style={{
                    left: x(t.min),
                    width: 1,
                    background: t.major ? "#e9e6de" : "#f2efe8",
                  }}
                />
              ))}

            {/* 冲突区 */}
            {conflictSegs.map((c, i) => (
              <div
                key={`cf-${i}`}
                className="pointer-events-none absolute"
                style={{
                  left: x(c.start),
                  width: Math.max(2, x(c.end) - x(c.start)),
                  top: PAD_TOP - 4,
                  height: layout.laneCount * rowH + 4,
                  background:
                    "repeating-linear-gradient(45deg, rgba(180,69,58,0.10) 0 5px, rgba(180,69,58,0) 5px 10px)",
                }}
              />
            ))}

            {/* 区间任务 */}
            {laneRows.map((row) => {
              const done = row.task.status === "done";
              const live = isPending(row);
              const hue = hues.get(row.task.id) ?? TASK_HUES[0];
              const color = done ? hue.bg : live ? NOW_COLOR : colorOf(row.task);
              const edge = done ? hue.edge : live ? NOW_EDGE : withAlpha(color, 1);
              const inkStyle = { color: done ? hue.ink : live ? NOW_INK : undefined };
              const selected = row.task.id === selectedId;
              const top = PAD_TOP + row.lane * rowH;

              const plannedLeft = row.planned ? x(row.planned.start) : 0;
              const plannedWidth = row.planned
                ? Math.max(3, Math.min(width - 2, x(row.planned.end)) - plannedLeft)
                : 0;
              const compact = plannedWidth < 92;

              return (
                <div key={row.task.id}>
                  {row.planned && (
                    <button
                      type="button"
                      tabIndex={0}
                      onClick={() => {
                        if (suppressClick.current) return;
                        onSelect(row.task.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") onSelect(row.task.id);
                      }}
                      onMouseEnter={(e) => showHover(row.task, e.clientX, e.clientY)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(null)}
                      title={taskTitle(row.task.title, locale)}
                      aria-label={t("timeline.aria.interval", {
                        title: taskTitle(row.task.title, locale),
                        start: fmtHM(row.planned.start),
                        end: fmtHM(row.planned.end),
                      })}
                      className="absolute flex items-center gap-1.5 overflow-hidden rounded-md px-1.5 text-left transition-shadow"
                      style={{
                        left: plannedLeft,
                        width: plannedWidth,
                        top,
                        height: barH,
                        background: done || live
                          ? color
                          : withAlpha(color, compact ? 0.62 : 0.22),
                        borderLeft: `3px solid ${edge}`,
                        boxShadow: selected
                          ? `0 0 0 2px ${withAlpha(edge, 0.5)}`
                          : done || live
                            ? `inset 0 0 0 1px ${withAlpha(edge, 0.45)}`
                            : undefined,
                      }}
                    >
                      {row.planned.clippedStart && (
                        <span
                          className="num shrink-0 text-[15px] text-muted"
                          style={inkStyle}
                        >
                          ←
                        </span>
                      )}
                      {plannedWidth >= 92 &&
                        (plannedWidth >= 220 ? (
                          <span className="flex min-w-0 flex-col justify-center">
                            <span
                              className="truncate text-[19.5px] font-medium leading-[27px] text-ink"
                              style={{ textDecoration: done ? "line-through" : undefined }}
                            >
                              {taskTitle(row.task.title, locale)}
                            </span>
                            <span
                              className="num truncate text-[15px] leading-[21px] text-muted"
                              style={inkStyle}
                            >
                              {fmtHM(row.planned.start)}–{fmtHM(row.planned.end)} ·{" "}
                              {fmtDur(row.planned.end - row.planned.start)}
                              {row.task.owner ? ` · ${row.task.owner}` : ""}
                            </span>
                          </span>
                        ) : (
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="truncate text-[18px] font-medium leading-[24px] text-ink"
                              style={{ textDecoration: done ? "line-through" : undefined }}
                            >
                              {taskTitle(row.task.title, locale)}
                            </span>
                            {row.task.owner && plannedWidth >= 150 && (
                              <span
                                className="shrink-0 text-[14.5px] text-muted"
                                style={inkStyle}
                              >
                                {row.task.owner}
                              </span>
                            )}
                          </span>
                        ))}
                      {plannedWidth > 320 &&
                        !row.planned.clippedEnd &&
                        x(row.planned.end) <= width - 6 && (
                        <span
                          className="num ml-auto shrink-0 text-[15px] text-muted"
                          style={inkStyle}
                        >
                          {fmtHM(row.planned.start)}–{fmtHM(row.planned.end)}
                        </span>
                      )}
                      {row.planned.clippedEnd && (
                        <span
                          className="num shrink-0 text-[15px] text-muted"
                          style={inkStyle}
                        >
                          →
                        </span>
                      )}
                    </button>
                  )}

                  {/* 实际时间细条 */}
                  {row.actual && row.planned && (
                    <div
                      className="pointer-events-none absolute rounded-full"
                      style={{
                        left: x(row.actual.start),
                        width: Math.max(2, x(row.actual.end) - x(row.actual.start)),
                        top: top + barH + 5,
                        height: 6,
                        background: done ? hue.edge : live ? NOW_EDGE : withAlpha(color, 0.6),
                      }}
                    />
                  )}

                  {/* 只有实际时间：虚线框 */}
                  {row.actual && !row.planned && (
                    <button
                      type="button"
                      onClick={() => {
                        if (suppressClick.current) return;
                        onSelect(row.task.id);
                      }}
                      className="absolute flex items-center overflow-hidden rounded-md border border-dashed px-1.5 text-left"
                      style={{
                        left: x(row.actual.start),
                        width: Math.max(3, Math.min(width - 2, x(row.actual.end)) - x(row.actual.start)),
                        top,
                        height: barH,
                        borderColor: done ? hue.edge : live ? NOW_EDGE : withAlpha(color, 0.6),
                        background: done ? hue.bg : live ? NOW_COLOR : withAlpha(color, 0.06),
                      }}
                    >
                      {Math.min(width - 2, x(row.actual.end)) - x(row.actual.start) >= 92 && (
                        <span
                          className="truncate text-[18px] text-ink"
                          style={{ textDecoration: done ? "line-through" : undefined }}
                        >
                          {taskTitle(row.task.title, locale)}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              );
            })}

            {/* 时刻层：紧贴条形下方，避免与上方区间脱节 */}
            {showPoints && (
              <div
                className="absolute inset-x-0"
                style={{
                  top: PAD_TOP + layout.laneCount * rowH + 18,
                  height: STRIP_H,
                }}
              >
                {layout.points.map((p) => {
                  const done = p.task.status === "done";
                  const live =
                    !done && nowTick !== null && nowTick >= p.minute;
                  const color = done
                    ? (hues.get(p.task.id) ?? TASK_HUES[0]).edge
                    : live
                      ? NOW_EDGE
                      : colorOf(p.task);
                  const left = x(p.minute);
                  if (left < -4 || left > width + 4) return null;
                  return (
                    <div key={`mk-${p.task.id}`}>
                      <div
                        className="absolute w-[2px]"
                        style={{
                          left,
                          bottom: 6,
                          height: 54,
                          background: withAlpha(color, done || live ? 0.75 : 0.45),
                        }}
                      />
                      <div
                        className="absolute h-[9px] w-[9px] rounded-full ring-2 ring-panel"
                        style={{
                          left: left - 3.5,
                          bottom: 2,
                          background: color,
                          boxShadow: `0 0 0 2px ${withAlpha(color, 0.18)}`,
                        }}
                      />
                    </div>
                  );
                })}

                {chips.map((c) => {
                  const done = c.task.status === "done";
                  const live =
                    !done && nowTick !== null && nowTick >= c.minute;
                  const hue = hues.get(c.task.id) ?? TASK_HUES[0];
                  const color = done ? hue.edge : live ? NOW_EDGE : colorOf(c.task);
                  const chipInkStyle = { color: done ? hue.ink : live ? NOW_INK : undefined };
                  return (
                    <button
                      key={`chip-${c.task.id}`}
                      type="button"
                      onClick={() => {
                        if (suppressClick.current) return;
                        onSelect(c.task.id);
                      }}
                      onMouseEnter={(e) => showHover(c.task, e.clientX, e.clientY)}
                      onMouseLeave={() => setHover(null)}
                      className="absolute flex items-center gap-1.5 rounded-full border bg-panel px-2.5 py-1.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)]"
                      style={{
                        left: c.left,
                        width: c.w,
                        bottom: 66 + c.row * 42,
                        borderColor: done ? hue.edge : live ? NOW_EDGE : withAlpha(color, 0.45),
                        background: done ? hue.bg : live ? NOW_COLOR : undefined,
                      }}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: color }}
                      />
                      <span
                        className="num shrink-0 text-[15px] text-muted"
                        style={chipInkStyle}
                      >
                        {fmtHM(c.minute)}
                      </span>
                      <span
                        className="truncate text-[18px] text-ink"
                        style={{ textDecoration: done ? "line-through" : undefined }}
                      >
                        {taskTitle(c.task.title, locale)}
                      </span>
                      {c.task.owner && (
                        <span
                          className="shrink-0 text-[14.5px] text-muted"
                          style={chipInkStyle}
                        >
                          {c.task.owner}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 当前时间 */}
            {nowVisible && nowMin !== null && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-[1px]"
                style={{ left: x(nowMin), background: "rgba(180,69,58,0.55)" }}
              >
                <span
                  className="num absolute left-0 top-0 rounded-full bg-danger px-1.5 py-[2px] text-[13.5px] font-medium text-white"
                  style={{ transform: "translateX(-50%)" }}
                >
                  {fmtHM(nowMin)}
                </span>
              </div>
            )}

            {/* 拖拽选区 */}
            {preview && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-30 border-x border-accent/50 bg-accent/[0.08]"
                style={{
                  left: x(preview.from),
                  width: Math.max(1, x(preview.to) - x(preview.from)),
                }}
              >
                <span className="num absolute left-1 top-1 rounded bg-accent px-1.5 py-0.5 text-[15px] text-white">
                  {fmtHM(preview.from)} – {fmtHM(preview.to)}
                </span>
              </div>
            )}

            {laneRows.length === 0 && !showPoints && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                <p className="text-[19.5px] text-muted">{t("timeline.empty")}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    {
                      key: "deepWork",
                      label: `09:00 ${t("timeline.sample.deepWork")}`,
                      title: t("timeline.sample.deepWork"),
                      min: 540,
                    },
                    {
                      key: "standup",
                      label: `10:30 ${t("timeline.sample.standup")}`,
                      title: t("timeline.sample.standup"),
                      min: 630,
                    },
                    {
                      key: "review",
                      label: `20:00 ${t("timeline.sample.review")}`,
                      title: t("timeline.sample.review"),
                      min: 1200,
                    },
                  ].map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => onCreateAt(s.min, s.title)}
                      className="rounded-full border border-dashed border-line px-3 py-1.5 text-[16.5px] text-ink-soft transition hover:border-accent/60 hover:text-accent"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 看板模式默认隐藏统计，点「统计」时以浮层形式弹出 */}
      {compact ? (
        statsOpen && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[78vh] overflow-y-auto border-t border-line bg-panel pb-3 shadow-[0_-16px_40px_-24px_rgba(0,0,0,0.4)]">
            <Insights layout={layout} lists={lists} metrics={metrics} />
            <MetricsBar
              metrics={metrics}
              rangeLabel={zoomed ? t("timeline.rangeLabel.zoomed") : t("timeline.rangeLabel.all")}
              zoomed={zoomed}
            />
          </div>
        )
      ) : (
        <>
          <Insights layout={layout} lists={lists} metrics={metrics} />
          <MetricsBar
            metrics={metrics}
            rangeLabel={zoomed ? t("timeline.rangeLabel.zoomed") : t("timeline.rangeLabel.all")}
            zoomed={zoomed}
          />
        </>
      )}

      {hover && (
        <div
          className="pointer-events-none fixed z-50 w-[232px] rounded-lg border border-line bg-panel p-2.5 shadow-[0_12px_28px_-10px_rgba(0,0,0,0.3)]"
          style={{ left: hover.left, top: hover.top }}
        >
          <div className="mb-1 text-[18px] font-medium leading-snug">{taskTitle(hover.task.title, locale)}</div>
          <div className="num space-y-0.5 text-[16.5px] text-muted">
            <div>
              {t("timeline.hover.planned")}
              {hover.task.plannedStart ? hover.task.plannedStart.slice(11, 16) : "—"}
              {hover.task.plannedEnd
                ? ` – ${hover.task.plannedEnd.slice(11, 16)}`
                : t("timeline.hover.point")}
            </div>
            <div>
              {t("timeline.hover.actual")}
              {hover.task.actualStart ? hover.task.actualStart.slice(11, 16) : "—"}
              {hover.task.actualEnd ? ` – ${hover.task.actualEnd.slice(11, 16)}` : ""}
            </div>
            {hover.task.plannedStart && hover.task.plannedEnd && hover.task.actualStart && hover.task.actualEnd && (
              <div className="text-ink-soft">
                {t("timeline.hover.delta")}
                {(() => {
                  const planned = minuteGap(hover.task.plannedStart, hover.task.plannedEnd) ?? 0;
                  const actual = minuteGap(hover.task.actualStart, hover.task.actualEnd) ?? 0;
                  const d = actual - planned;
                  return `${d === 0 ? t("drawer.even") : d > 0 ? "+" : "−"}${fmtDur(Math.abs(d))}`;
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}




