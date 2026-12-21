import type { Task } from "./types";
import { DAY_MIN, isoNow, parseLocal, startOfDayKey } from "./time";

export interface Seg {
  start: number;
  end: number;
  clippedStart: boolean;
  clippedEnd: boolean;
}

export interface DayRow {
  task: Task;
  lane: number;
  /** 计划区间（结束为空则为 null） */
  planned: Seg | null;
  /** 实际区间 */
  actual: Seg | null;
  /** 计划时刻（只有开始、没有结束） */
  point: number | null;
  /** 实际时刻（只有开始、没有结束） */
  actualPoint: number | null;
}

export interface DayLayout {
  rows: DayRow[];
  /** 只作为时刻存在的任务（不占泳道） */
  points: { task: Task; minute: number; actual: boolean }[];
  laneCount: number;
}

/** 把一对时间裁剪到某一天，返回当日区间 */
export function segOf(
  startStr: string | null,
  endStr: string | null,
  dayKey: string,
): Seg | null {
  const s = parseLocal(startStr);
  const e = parseLocal(endStr);
  if (!s || !e) return null;
  const dayStart = startOfDayKey(dayKey).getTime();
  const sMin = (s.getTime() - dayStart) / 60000;
  const eMin = (e.getTime() - dayStart) / 60000;
  if (eMin <= sMin) return null;
  const clippedStart = sMin < 0;
  const clippedEnd = eMin > DAY_MIN;
  const start = Math.max(0, sMin);
  const end = Math.min(DAY_MIN, eMin);
  if (end <= start) return null;
  return { start, end, clippedStart, clippedEnd };
}

function pointOf(value: string | null, dayKey: string): number | null {
  const d = parseLocal(value);
  if (!d) return null;
  const dayStart = startOfDayKey(dayKey).getTime();
  const m = (d.getTime() - dayStart) / 60000;
  if (m < 0 || m >= DAY_MIN) return null;
  return m;
}

/**
 * 当日布局：区间任务按 first-fit 分配泳道；时刻任务单独成层。
 */
export function buildDay(tasks: Task[], dayKey: string): DayLayout {
  const rows: DayRow[] = [];

  for (const task of tasks) {
    const planned = segOf(task.plannedStart, task.plannedEnd, dayKey);
    // 进行中且没填结束时间：实际条一路画到「现在」
    const actualEnd =
      task.actualEnd ??
      (task.status === "doing" && task.actualStart ? isoNow() : null);
    const actual = segOf(task.actualStart, actualEnd, dayKey);
    const point = planned
      ? null
      : pointOf(task.plannedStart, dayKey);
    const actualPoint = actual ? null : pointOf(task.actualStart, dayKey);

    if (!planned && !actual && point === null && actualPoint === null) continue;
    rows.push({ task, lane: 0, planned, actual, point, actualPoint });
  }

  // 只有区间（或区间缺省时退化为零宽）的进入泳道分配
  const laneRows = rows.filter((r) => r.planned || r.actual);
  const sorted = [...laneRows].sort((a, b) => {
    const sa = (a.planned ?? a.actual)!.start;
    const sb = (b.planned ?? b.actual)!.start;
    if (sa !== sb) return sa - sb;
    const ea = (a.planned ?? a.actual)!.end;
    const eb = (b.planned ?? b.actual)!.end;
    return eb - ea;
  });

  const laneEnds: number[] = [];
  for (const row of sorted) {
    const start = Math.min(
      row.planned?.start ?? Infinity,
      row.actual?.start ?? Infinity,
    );
    const end = Math.max(row.planned?.end ?? -Infinity, row.actual?.end ?? -Infinity);
    let lane = laneEnds.findIndex((lastEnd) => lastEnd <= start + 0.001);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = Math.max(laneEnds[lane], end);
    }
    row.lane = lane;
  }

  const points = rows
    .filter((r) => r.point !== null || r.actualPoint !== null)
    .map((r) => ({
      task: r.task,
      minute: (r.point ?? r.actualPoint) as number,
      actual: r.point === null,
    }))
    .sort((a, b) => a.minute - b.minute);

  return { rows, points, laneCount: Math.max(1, laneEnds.length) };
}
