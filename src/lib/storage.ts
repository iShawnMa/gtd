import type { AppState, Task, TaskList } from "./types";
import { sanitizeReasons } from "./pomodoro";

export const STORAGE_KEY = "gtd.state.v1";

function isTask(v: unknown): v is Task {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  return typeof t.id === "string" && typeof t.title === "string";
}

function isList(v: unknown): v is TaskList {
  if (!v || typeof v !== "object") return false;
  const l = v as Record<string, unknown>;
  return typeof l.id === "string" && typeof l.name === "string";
}

/** 宽松校验：字段缺失补默认值，脏数据整条丢弃 */
export function normalizeState(raw: unknown): AppState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tasks)) return null;

  const tasks = obj.tasks.filter(isTask).map((t) => ({
    ...t,
    notes: t.notes ?? "",
    listId: t.listId ?? null,
    owner: typeof t.owner === "string" && t.owner.trim() ? t.owner.trim() : null,
    status: t.status ?? "inbox",
    priority: (t.priority ?? 0) as Task["priority"],
    plannedStart: t.plannedStart ?? null,
    plannedEnd: t.plannedEnd ?? null,
    actualStart: t.actualStart ?? null,
    actualEnd: t.actualEnd ?? null,
    createdAt: t.createdAt ?? new Date().toISOString(),
    updatedAt: t.updatedAt ?? new Date().toISOString(),
    completedAt: t.completedAt ?? null,
  }));

  const lists = (Array.isArray(obj.lists) ? obj.lists : []).filter(isList);
  const ownersRaw = Array.isArray(obj.owners) ? obj.owners : [];
  const owners = ownersRaw
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim())
    .filter((v, i, arr) => arr.indexOf(v) === i);
  const settingsObj = (obj.settings ?? {}) as Partial<AppState["settings"]>;

  return {
    version: 1,
    tasks,
    lists,
    owners,
    settings: {
      defaultDuration: Number(settingsObj.defaultDuration) || 60,
      showActual: settingsObj.showActual !== false,
      interruptReasons: sanitizeReasons(settingsObj.interruptReasons),
    },
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

export function loadState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** 从服务端（SQLite，data/gtd.db）读取；超时或库为空都返回 null */
const API_BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const STATE_URL = `${API_BASE}/api/state`;

export async function fetchRemoteState(): Promise<AppState | null> {
  const res = await fetch(STATE_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`读取失败：HTTP ${res.status}`);
  const json = (await res.json()) as { state?: unknown };
  return normalizeState(json.state);
}

/** 整库写入服务端 SQLite */
export async function putRemoteState(state: AppState): Promise<void> {
  const res = await fetch(STATE_URL, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`写入失败：HTTP ${res.status}`);
}

export function estimateBytes(state: AppState): number {
  try {
    return new Blob([JSON.stringify(state)]).size;
  } catch {
    return 0;
  }
}

