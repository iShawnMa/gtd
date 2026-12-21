import type { DayLayout } from "./layout";

export interface FreeBlock {
  start: number;
  end: number;
}

export interface Metrics {
  plannedMin: number;
  actualMin: number;
  delta: number;
  /** 时间利用率 = 实际占用 / 视窗时长 */
  coverage: number;
  /** 排班密度 = 计划占用 / 视窗时长 */
  plannedCoverage: number;
  conflictMin: number;
  conflictTasks: number;
  freeBlocks: FreeBlock[];
  freeTotal: number;
  longestFree: FreeBlock | null;
  intervalCount: number;
  pointCount: number;
  doneCount: number;
  totalCount: number;
}

export interface Viewport {
  start: number;
  span: number;
}

export function computeMetrics(layout: DayLayout, vp: Viewport): Metrics {
  const vs = vp.start;
  const ve = vp.start + vp.span;

  let plannedMin = 0;
  let actualMin = 0;
  const plannedSegs: FreeBlock[] = [];

  for (const row of layout.rows) {
    if (row.planned) {
      const s = Math.max(row.planned.start, vs);
      const e = Math.min(row.planned.end, ve);
      if (e > s) {
        plannedMin += e - s;
        plannedSegs.push({ start: s, end: e });
      }
    }
    if (row.actual) {
      const s = Math.max(row.actual.start, vs);
      const e = Math.min(row.actual.end, ve);
      if (e > s) actualMin += e - s;
    }
  }

  // 冲突：扫描线，统计「同时占用 >= 2 个任务」的时长（不重复计）
  const events: { t: number; d: number }[] = [];
  for (const s of plannedSegs) {
    events.push({ t: s.start, d: 1 }, { t: s.end, d: -1 });
  }
  events.sort((a, b) => (a.t === b.t ? a.d - b.d : a.t - b.t));
  let active = 0;
  let prev: number | null = null;
  let conflictMin = 0;
  for (const ev of events) {
    if (prev !== null && active >= 2) conflictMin += ev.t - prev;
    active = Math.max(0, active + ev.d);
    prev = ev.t;
  }
  const conflictTasks = conflictMin > 0
    ? layout.rows.filter((r) => {
        if (!r.planned) return false;
        const s = Math.max(r.planned.start, vs);
        const e = Math.min(r.planned.end, ve);
        if (e <= s) return false;
        return layout.rows.some((o) => {
          if (o === r || !o.planned) return false;
          const os = Math.max(o.planned.start, vs);
          const oe = Math.min(o.planned.end, ve);
          return os < e && s < oe;
        });
      }).length
    : 0;

  // 空闲块：视窗 - 计划区间并集，>=15 分钟计入
  const merged: FreeBlock[] = [];
  for (const s of [...plannedSegs].sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else merged.push({ ...s });
  }
  let cursor = vs;
  const freeBlocks: FreeBlock[] = [];
  for (const seg of merged) {
    if (seg.start - cursor >= 15) freeBlocks.push({ start: cursor, end: seg.start });
    cursor = Math.max(cursor, seg.end);
  }
  if (ve - cursor >= 15) freeBlocks.push({ start: cursor, end: ve });
  const freeTotal = freeBlocks.reduce((acc, b) => acc + (b.end - b.start), 0);
  const longestFree = freeBlocks.reduce<FreeBlock | null>(
    (best, b) => (!best || b.end - b.start > best.end - best.start ? b : best),
    null,
  );

  const rowsInView = layout.rows.filter((r) => {
    const s = r.planned?.start ?? r.actual?.start ?? r.point ?? Infinity;
    const e = r.planned?.end ?? r.actual?.end ?? r.point ?? -Infinity;
    return e > vs && s < ve;
  });
  const doneCount = rowsInView.filter((r) => r.task.status === "done").length;

  return {
    plannedMin,
    actualMin,
    delta: actualMin - plannedMin,
    coverage: ve > vs ? actualMin / (ve - vs) : 0,
    plannedCoverage: ve > vs ? plannedMin / (ve - vs) : 0,
    conflictMin,
    conflictTasks,
    freeBlocks,
    freeTotal,
    longestFree,
    intervalCount: rowsInView.filter((r) => r.planned || r.actual).length,
    pointCount: layout.points.filter((p) => p.minute >= vs && p.minute <= ve).length,
    doneCount,
    totalCount: rowsInView.length,
  };
}
