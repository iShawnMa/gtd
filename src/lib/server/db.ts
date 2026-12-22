import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AppState, Task, TaskList, TaskStatus } from "@/lib/types";
import { sanitizeReasons } from "@/lib/pomodoro";

/**
 * 数据文件：默认 <进程工作目录>/data/gtd.db
 * 用 GTD_DATA_DIR 可指定到别处——standalone 部署时进程在 .next/standalone 里，
 * 指向一个固定目录才不会跟着构建产物一起被清掉。
 * 只允许在服务端（Route Handler / Server Component）引用本文件。
 */
const DATA_DIR = process.env.GTD_DATA_DIR
  ? path.resolve(process.env.GTD_DATA_DIR)
  : path.join(process.cwd(), "data");
export const DB_PATH = path.join(DATA_DIR, "gtd.db");

let db: DatabaseSync | null = null;

function open(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const conn = new DatabaseSync(DB_PATH);
  conn.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS lists (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      color       TEXT NOT NULL,
      sort_order  INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id           TEXT PRIMARY KEY,
      title        TEXT NOT NULL,
      notes        TEXT NOT NULL DEFAULT '',
      list_id      TEXT,
      owner        TEXT,
      status       TEXT NOT NULL DEFAULT 'inbox',
      priority     INTEGER NOT NULL DEFAULT 0,
      planned_start TEXT,
      planned_end   TEXT,
      actual_start  TEXT,
      actual_end    TEXT,
      created_at   TEXT NOT NULL,
      updated_at   TEXT NOT NULL,
      completed_at TEXT,
      sort_order   INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_planned_start ON tasks(planned_start);

    -- 番茄钟记录：独立表，不进 AppState 的全量覆盖写
    CREATE TABLE IF NOT EXISTS pomodoros (
      id           TEXT PRIMARY KEY,
      task_id      TEXT,
      owner        TEXT,
      label        TEXT NOT NULL DEFAULT '',
      planned_min  INTEGER NOT NULL,
      started_at   TEXT NOT NULL,
      ends_at      TEXT NOT NULL,
      ended_at     TEXT,
      focus_sec    INTEGER NOT NULL DEFAULT 0,
      status       TEXT NOT NULL DEFAULT 'running',
      reason       TEXT,
      reason_note  TEXT,
      created_at   TEXT NOT NULL,
      updated_at   TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pomo_started ON pomodoros(started_at);
    CREATE INDEX IF NOT EXISTS idx_pomo_status ON pomodoros(status);

    CREATE TABLE IF NOT EXISTS settings (
      id               INTEGER PRIMARY KEY CHECK (id = 1),
      default_duration INTEGER NOT NULL DEFAULT 60,
      show_actual      INTEGER NOT NULL DEFAULT 1,
      updated_at       TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  // 老库补列：任务所属人（SQLite 的 ALTER TABLE ADD COLUMN 是幂等的失败也无害）
  try {
    conn.exec("ALTER TABLE tasks ADD COLUMN owner TEXT");
  } catch {
    // 列已存在
  }
  db = conn;
  return db;
}

/** 供其它服务端模块（如番茄钟）复用同一个连接 */
export function getDb(): DatabaseSync {
  return open();
}

/** 人员名单去重、去空，保持原有顺序 */
function normalizeOwners(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const v of list) {
    if (typeof v !== "string") continue;
    const name = v.trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

function parseOwners(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    return normalizeOwners(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** 打断原因列表存在 meta 里（JSON 数组），老库没有这个 key 时回落到默认值 */
function parseReasons(raw: string | undefined): string[] {
  if (!raw) return sanitizeReasons(null);
  try {
    return sanitizeReasons(JSON.parse(raw));
  } catch {
    return sanitizeReasons(null);
  }
}

type TaskRow = {
  id: string;
  title: string;
  notes: string;
  list_id: string | null;
  owner: string | null;
  status: string;
  priority: number;
  planned_start: string | null;
  planned_end: string | null;
  actual_start: string | null;
  actual_end: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

function rowToTask(r: TaskRow): Task {
  return {
    id: r.id,
    title: r.title,
    notes: r.notes ?? "",
    listId: r.list_id ?? null,
    owner: r.owner && String(r.owner).trim() ? String(r.owner) : null,
    status: (r.status ?? "inbox") as TaskStatus,
    priority: (r.priority ?? 0) as Task["priority"],
    plannedStart: r.planned_start ?? null,
    plannedEnd: r.planned_end ?? null,
    actualStart: r.actual_start ?? null,
    actualEnd: r.actual_end ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    completedAt: r.completed_at ?? null,
  };
}

/** 读库；库里没有任何任务也没有清单时返回 null，交给调用方决定用哪些初始数据 */
export function readState(): AppState | null {
  const conn = open();
  const taskRows = conn.prepare("SELECT * FROM tasks ORDER BY sort_order ASC").all() as unknown as TaskRow[];
  const listRows = conn.prepare("SELECT * FROM lists ORDER BY sort_order ASC").all() as unknown as {
    id: string;
    name: string;
    color: string;
  }[];
  const settingsRow = conn
    .prepare("SELECT * FROM settings WHERE id = 1")
    .get() as unknown as { default_duration: number; show_actual: number; updated_at: string } | undefined;
  const metaRows = conn.prepare("SELECT key, value FROM meta").all() as unknown as {
    key: string;
    value: string;
  }[];

  if (taskRows.length === 0 && listRows.length === 0) return null;

  const meta = new Map(metaRows.map((m) => [m.key, m.value]));

  const lists: TaskList[] = listRows.map((l) => ({ id: l.id, name: l.name, color: l.color }));

  return {
    version: 1,
    tasks: taskRows.map(rowToTask),
    lists,
    owners: parseOwners(meta.get("owners")),
    settings: {
      defaultDuration: settingsRow ? Number(settingsRow.default_duration) || 60 : 60,
      showActual: settingsRow ? settingsRow.show_actual !== 0 : true,
      interruptReasons: parseReasons(meta.get("interrupt_reasons")),
    },
    updatedAt: meta.get("updated_at") ?? new Date().toISOString(),
  };
}

/** 整库覆盖写：先清空再写入，单事务保证一致性 */
export function writeState(state: AppState): void {
  const conn = open();
  const now = state.updatedAt || new Date().toISOString();

  const delTasks = conn.prepare("DELETE FROM tasks");
  const delLists = conn.prepare("DELETE FROM lists");
  const insTask = conn.prepare(`
    INSERT INTO tasks (id, title, notes, list_id, owner, status, priority,
      planned_start, planned_end, actual_start, actual_end,
      created_at, updated_at, completed_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insList = conn.prepare("INSERT INTO lists (id, name, color, sort_order) VALUES (?, ?, ?, ?)");
  const upsertSettings = conn.prepare(`
    INSERT INTO settings (id, default_duration, show_actual, updated_at)
    VALUES (1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      default_duration = excluded.default_duration,
      show_actual = excluded.show_actual,
      updated_at = excluded.updated_at
  `);
  const upsertMeta = conn.prepare(`
    INSERT INTO meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);

  conn.exec("BEGIN");
  try {
    delTasks.run();
    delLists.run();
    state.lists.forEach((l, i) => insList.run(l.id, l.name, l.color, i));
    state.tasks.forEach((t, i) =>
      insTask.run(
        t.id,
        t.title,
        t.notes ?? "",
        t.listId ?? null,
        t.owner ?? null,
        t.status ?? "inbox",
        t.priority ?? 0,
        t.plannedStart ?? null,
        t.plannedEnd ?? null,
        t.actualStart ?? null,
        t.actualEnd ?? null,
        t.createdAt,
        t.updatedAt,
        t.completedAt ?? null,
        i,
      ),
    );
    upsertSettings.run(state.settings?.defaultDuration ?? 60, state.settings?.showActual === false ? 0 : 1, now);
    upsertMeta.run("owners", JSON.stringify(normalizeOwners(state.owners)));
    upsertMeta.run(
      "interrupt_reasons",
      JSON.stringify(sanitizeReasons(state.settings?.interruptReasons)),
    );
    upsertMeta.run("updated_at", now);
    conn.exec("COMMIT");
  } catch (err) {
    conn.exec("ROLLBACK");
    throw err;
  }
}


