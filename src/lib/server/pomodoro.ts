import { getDb } from "./db";
import { uid } from "@/lib/id";
import type { Pomodoro, PomodoroStats, PomodoroStatus } from "@/lib/pomodoro";

type Row = {
  id: string;
  task_id: string | null;
  owner: string | null;
  label: string | null;
  planned_min: number;
  started_at: string;
  ends_at: string;
  ended_at: string | null;
  focus_sec: number;
  status: string;
  reason: string | null;
  reason_note: string | null;
  created_at: string;
  updated_at: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

function rowToPomodoro(r: Row): Pomodoro {
  return {
    id: r.id,
    taskId: r.task_id ?? null,
    owner: r.owner && String(r.owner).trim() ? String(r.owner) : null,
    label: r.label ?? "",
    plannedMin: Number(r.planned_min) || 0,
    startedAt: r.started_at,
    endsAt: r.ends_at,
    endedAt: r.ended_at ?? null,
    focusSec: Number(r.focus_sec) || 0,
    status: (r.status ?? "running") as PomodoroStatus,
    reason: r.reason ?? null,
    reasonNote: r.reason_note ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/**
 * 惰性结算：时间已过但仍是 running 的记录，按「到点即完成」补记为 completed。
 * 只在读/写入口调用，不需要后台定时器。
 */
export function settleStale(): number {
  const now = nowIso();
  const res = getDb()
    .prepare(
      `UPDATE pomodoros
          SET status = 'completed',
              ended_at = ends_at,
              focus_sec = planned_min * 60,
              updated_at = ?
        WHERE status = 'running' AND ends_at < ?`,
    )
    .run(now, now);
  return Number(res.changes ?? 0);
}

export function findRunning(): Pomodoro | null {
  const row = getDb()
    .prepare(`SELECT * FROM pomodoros WHERE status = 'running' ORDER BY started_at DESC LIMIT 1`)
    .get() as unknown as Row | undefined;
  return row ? rowToPomodoro(row) : null;
}

export function getPomodoro(id: string): Pomodoro | null {
  const row = getDb().prepare(`SELECT * FROM pomodoros WHERE id = ?`).get(id) as unknown as
    | Row
    | undefined;
  return row ? rowToPomodoro(row) : null;
}

export function createPomodoro(input: {
  plannedMin: number;
  owner?: string | null;
  taskId?: string | null;
  label?: string;
}): Pomodoro {
  const now = new Date();
  const startedAt = now.toISOString();
  const endsAt = new Date(now.getTime() + input.plannedMin * 60_000).toISOString();
  const id = uid("p");
  const iso = startedAt;
  getDb()
    .prepare(
      `INSERT INTO pomodoros
        (id, task_id, owner, label, planned_min, started_at, ends_at, ended_at,
         focus_sec, status, reason, reason_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 'running', NULL, NULL, ?, ?)`,
    )
    .run(
      id,
      input.taskId ?? null,
      input.owner ?? null,
      (input.label ?? "").slice(0, 200),
      input.plannedMin,
      startedAt,
      endsAt,
      iso,
      iso,
    );
  const created = getPomodoro(id);
  if (!created) throw new Error("创建番茄记录失败");
  return created;
}

export function closePomodoro(
  id: string,
  patch: {
    status: PomodoroStatus;
    reason?: string | null;
    note?: string | null;
    focusSec?: number;
  },
): Pomodoro | null {
  const current = getPomodoro(id);
  if (!current) return null;
  if (current.status !== "running") return current;

  const iso = nowIso();
  const planned = current.plannedMin * 60;
  const elapsed = Math.max(
    0,
    Math.round((Date.now() - Date.parse(current.startedAt)) / 1000),
  );
  let focus =
    typeof patch.focusSec === "number" && Number.isFinite(patch.focusSec)
      ? Math.round(patch.focusSec)
      : elapsed;
  focus = Math.max(0, Math.min(planned, focus));
  if (patch.status === "cancelled") focus = 0;

  getDb()
    .prepare(
      `UPDATE pomodoros
          SET status = ?, ended_at = ?, focus_sec = ?, reason = ?, reason_note = ?, updated_at = ?
        WHERE id = ? AND status = 'running'`,
    )
    .run(
      patch.status,
      patch.status === "completed" ? current.endsAt : iso,
      focus,
      patch.reason?.trim() || null,
      patch.note?.trim() || null,
      iso,
      id,
    );
  return getPomodoro(id);
}

export function listPomodoros(opts: {
  from?: string | null;
  to?: string | null;
  owner?: string | null;
  limit?: number;
}): Pomodoro[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.from) {
    where.push("started_at >= ?");
    args.push(opts.from);
  }
  if (opts.to) {
    where.push("started_at <= ?");
    args.push(opts.to);
  }
  if (opts.owner) {
    where.push("owner = ?");
    args.push(opts.owner);
  }
  const sql = `SELECT * FROM pomodoros ${
    where.length ? `WHERE ${where.join(" AND ")}` : ""
  } ORDER BY started_at DESC LIMIT ?`;
  args.push(Math.max(1, Math.min(1000, opts.limit ?? 100)));
  const rows = getDb().prepare(sql).all(...args) as unknown as Row[];
  return rows.map(rowToPomodoro);
}

export function summarize(opts: {
  from?: string | null;
  to?: string | null;
  owner?: string | null;
}): PomodoroStats {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.from) {
    where.push("started_at >= ?");
    args.push(opts.from);
  }
  if (opts.to) {
    where.push("started_at <= ?");
    args.push(opts.to);
  }
  if (opts.owner) {
    where.push("owner = ?");
    args.push(opts.owner);
  }
  const rows = getDb()
    .prepare(
      `SELECT status, reason, focus_sec FROM pomodoros ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`,
    )
    .all(...args) as unknown as { status: string; reason: string | null; focus_sec: number }[];

  let completed = 0;
  let interrupted = 0;
  let cancelled = 0;
  let focusSec = 0;
  const reasonCount = new Map<string, number>();

  for (const r of rows) {
    if (r.status === "completed") {
      completed += 1;
      focusSec += Number(r.focus_sec) || 0;
    } else if (r.status === "interrupted") {
      interrupted += 1;
      focusSec += Number(r.focus_sec) || 0;
      for (const part of String(r.reason ?? "").split(",")) {
        const key = part.trim();
        if (key) reasonCount.set(key, (reasonCount.get(key) ?? 0) + 1);
      }
    } else if (r.status === "cancelled") {
      cancelled += 1;
    }
  }

  const denom = completed + interrupted;
  const topReasons = [...reasonCount.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    completed,
    interrupted,
    cancelled,
    focusMin: Math.round(focusSec / 60),
    interruptRate: denom > 0 ? interrupted / denom : 0,
    topReasons,
  };
}