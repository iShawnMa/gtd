"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AppState, Task } from "@/lib/types";
import { uid } from "@/lib/id";
import { buildSeed } from "@/lib/seed";
import { DEFAULT_INTERRUPT_REASONS, MAX_REASON_CHARS, MAX_REASONS } from "@/lib/pomodoro";
import { resolveBrowserLocale, useI18n } from "@/components/I18nProvider";
import {
  STORAGE_KEY,
  fetchRemoteState,
  loadState,
  normalizeState,
  putRemoteState,
  saveState,
} from "@/lib/storage";

export type Action =
  | { type: "addTask"; task: Task }
  | { type: "updateTask"; id: string; patch: Partial<Task> }
  | { type: "deleteTask"; id: string }
  | { type: "toggleDone"; id: string }
  | { type: "addList"; name: string; color: string }
  | { type: "updateList"; id: string; patch: { name?: string; color?: string } }
  | { type: "deleteList"; id: string }
  | { type: "addOwner"; name: string }
  | { type: "updateOwner"; from: string; to: string }
  | { type: "deleteOwner"; name: string }
  | { type: "addReason"; name: string }
  | { type: "updateReason"; from: string; to: string }
  | { type: "deleteReason"; name: string }
  | { type: "resetReasons" }
  | { type: "replaceState"; state: AppState }
  | { type: "clearTasks" };

function touch(state: AppState): AppState {
  return { ...state, updatedAt: new Date().toISOString() };
}

function reduce(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "addTask":
      return touch({ ...state, tasks: [action.task, ...state.tasks] });

    case "updateTask":
      return touch({
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === action.id
            ? { ...t, ...action.patch, updatedAt: new Date().toISOString() }
            : t,
        ),
      });

    case "deleteTask":
      return touch({
        ...state,
        tasks: state.tasks.filter((t) => t.id !== action.id),
      });

    case "toggleDone":
      return touch({
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === action.id
            ? {
                ...t,
                status: t.status === "done" ? "todo" : "done",
                completedAt:
                  t.status === "done" ? null : new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      });

    case "addList":
      return touch({
        ...state,
        lists: [
          ...state.lists,
          { id: uid("l"), name: action.name, color: action.color },
        ],
      });

    case "updateList":
      return touch({
        ...state,
        lists: state.lists.map((l) =>
          l.id === action.id ? { ...l, ...action.patch } : l,
        ),
      });

    case "addOwner": {
      const name = action.name.trim();
      if (!name || state.owners.includes(name)) return state;
      return touch({ ...state, owners: [...state.owners, name] });
    }

    case "updateOwner": {
      const to = action.to.trim();
      const from = action.from;
      if (!to || from === to) return state;
      const owners = state.owners.map((n) => (n === from ? to : n));
      return touch({
        ...state,
        owners: owners.filter((n, i) => owners.indexOf(n) === i),
        tasks: state.tasks.map((t) => (t.owner === from ? { ...t, owner: to } : t)),
      });
    }

    case "deleteOwner": {
      const name = action.name;
      return touch({
        ...state,
        owners: state.owners.filter((n) => n !== name),
        tasks: state.tasks.map((t) => (t.owner === name ? { ...t, owner: null } : t)),
      });
    }

    case "deleteList":
      // 删清单不删任务：把任务上的归属清空
      return touch({
        ...state,
        lists: state.lists.filter((l) => l.id !== action.id),
        tasks: state.tasks.map((t) =>
          t.listId === action.id ? { ...t, listId: null } : t,
        ),
      });

    // 打断原因只影响以后的选择；已记录的番茄钟保留原来的原因文本
    case "addReason": {
      const name = action.name.trim().slice(0, MAX_REASON_CHARS);
      const reasons = state.settings.interruptReasons;
      if (!name || reasons.includes(name) || reasons.length >= MAX_REASONS) return state;
      return touch({
        ...state,
        settings: { ...state.settings, interruptReasons: [...reasons, name] },
      });
    }

    case "updateReason": {
      const to = action.to.trim().slice(0, MAX_REASON_CHARS);
      const from = action.from;
      if (!to || from === to) return state;
      const reasons = state.settings.interruptReasons.map((n) => (n === from ? to : n));
      return touch({
        ...state,
        settings: {
          ...state.settings,
          interruptReasons: reasons.filter((n, i) => reasons.indexOf(n) === i),
        },
      });
    }

    case "deleteReason": {
      return touch({
        ...state,
        settings: {
          ...state.settings,
          interruptReasons: state.settings.interruptReasons.filter((n) => n !== action.name),
        },
      });
    }

    case "resetReasons":
      return touch({
        ...state,
        settings: {
          ...state.settings,
          interruptReasons: [...DEFAULT_INTERRUPT_REASONS],
        },
      });

    case "replaceState":
      return action.state;

    case "clearTasks":
      return touch({ ...state, tasks: [] });

    default:
      return state;
  }
}

interface StoreApi {
  state: AppState;
  dispatch: (action: Action) => void;
  newTask: (partial?: Partial<Task>) => Task;
}

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const skipNextSave = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // 兜底：10 秒还没结果就把原因显示出来，别让界面一直挂着
    const watchdog = window.setTimeout(() => {
      if (!cancelled) setLoadError((e) => e ?? t("store.timeout"));
    }, 10000);

    (async () => {
      let next: AppState | null = null;
      try {
        next = await fetchRemoteState();
      } catch (e) {
        next = null;
        if (!cancelled) {
          setLoadError(
            t("store.connectFailed", { msg: e instanceof Error ? e.message : String(e) }),
          );
        }
      }
      if (cancelled) return;

      if (!next) {
        // 数据库还是空的：优先把浏览器里已有的旧数据迁移进去，否则用示例数据。
        // 示例数据的语言按「这台设备」解析（cookie → localStorage → 浏览器语言），
        // 不能读 provider 里的 locale：那是服务端 cookie 的镜像，新访客永远是默认语言，
        // 而示例清单名一旦写进库就是普通数据，之后再切语言也不会变。
        try {
          next = loadState() ?? buildSeed(resolveBrowserLocale());
        } catch (e) {
          if (!cancelled) {
            setLoadError(
              t("store.cacheFailed", { msg: e instanceof Error ? e.message : String(e) }),
            );
          }
          return;
        }
        try {
          saveState(next);
        } catch {
          // 隐私模式/超限：本地镜像写不进去也继续，界面以内存数据为准
        }
        try {
          await putRemoteState(next);
        } catch {
          // 服务端不可用时不阻塞界面，localStorage 仍有一份
        }
        if (cancelled) return;
      }

      // 首帧数据来自服务端，跳过这一次自动回写
      skipNextSave.current = true;
      window.clearTimeout(watchdog);
      setState(next);
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(watchdog);
    };
    // 只在挂载时加载一次；t 仅用于错误文案
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 持久化（300ms 防抖，单一写入口）：SQLite 为准，localStorage 作镜像
  useEffect(() => {
    if (!state) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    const timer = setTimeout(() => {
      try {
        saveState(state);
      } catch {
        // 超限或隐私模式：静默失败，界面仍可用
      }
      void putRemoteState(state).catch(() => {
        // 服务端写失败：本地镜像已在，不弹错打断输入
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [state]);

  // 多标签页同步
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const next = normalizeState(JSON.parse(e.newValue));
        if (next) {
          skipNextSave.current = true;
          setState(next);
        }
      } catch {
        // 忽略脏数据
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const dispatch = useCallback((action: Action) => {
    setState((prev) => (prev ? reduce(prev, action) : prev));
  }, []);

  const newTask = useCallback((partial: Partial<Task> = {}): Task => {
    const now = new Date().toISOString();
    return {
      id: uid(),
      title: partial.title?.trim() ?? "",
      notes: "",
      listId: null,
      status: "inbox",
      priority: 0,
      plannedStart: null,
      plannedEnd: null,
      actualStart: null,
      actualEnd: null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      ...partial,
      owner: partial.owner ?? null,
    };
  }, []);

  const api = useMemo<StoreApi | null>(
    () => (state ? { state, dispatch, newTask } : null),
    [state, dispatch, newTask],
  );

  if (!api) {
    return (
      <div
        className="flex h-screen flex-col items-center justify-center gap-2 bg-paper px-6 text-center text-sm text-muted"
        suppressHydrationWarning
      >
        <span>{t("store.loading")}</span>
        <span
          id="load-diag"
          className="max-w-[78ch] text-xs break-all text-danger"
          suppressHydrationWarning
        />
        {loadError ? (
          <span className="max-w-[78ch] text-xs break-all text-danger">{loadError}</span>
        ) : null}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-1 rounded-md border border-line bg-panel px-3 py-1 text-xs text-ink-soft hover:bg-ink/5"
        >
          {t("store.retry")}
        </button>
        <script
          // 脚本还没跑起来时也能把错误显示出来（放在 SSR 首屏里，不依赖 hydration）
          dangerouslySetInnerHTML={{
            __html: [
              "window.addEventListener('error',function(e){var d=document.getElementById('load-diag');if(d&&!d.textContent){d.textContent='脚本错误：'+(e.message||'')+(e.filename?' @'+String(e.filename).slice(-48):'')}},true);",
              "window.addEventListener('unhandledrejection',function(e){var d=document.getElementById('load-diag');var r=e.reason;if(d&&!d.textContent){d.textContent='未处理异常：'+((r&&r.message)||String(r))}});",
            ].join(""),
          }}
        />
      </div>
    );
  }

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreApi {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore 必须在 StoreProvider 内使用");
  return ctx;
}



