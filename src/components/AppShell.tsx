"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/store/store";
import { TopBar } from "./TopBar";
import { TaskSidebar } from "./TaskSidebar";
import { Timeline } from "./timeline/Timeline";
import { TaskDrawer } from "./TaskDrawer";
import { SoftKeyboard } from "./SoftKeyboard";
import { ListManager } from "./ListManager";
import { OwnerManager } from "./OwnerManager";
import { InterruptReasonManager } from "./InterruptReasonManager";
import { useCompactMode } from "@/lib/useCompactMode";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useI18n } from "./I18nProvider";
import { shiftTime, startOfDayKey, toLocalInput, todayKey } from "@/lib/time";

/** "YYYY-MM-DDTHH:mm" → 当天第几分钟；解析失败返回 null */
function minutesOf(v: string | null): number | null {
  if (!v || v.length < 16) return null;
  const h = Number(v.slice(11, 13));
  const m = Number(v.slice(14, 16));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/** 「时刻型」任务（只填了计划开始）在标题栏里保留的时长窗口 */
const POINT_TASK_WINDOW_MIN = 30;

export function AppShell() {
  const { state, dispatch, newTask } = useStore();
  const { t, locale } = useI18n();
  const [dayKey, setDayKey] = useState(() => todayKey());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const [ownersOpen, setOwnersOpen] = useState(false);
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const [focusTitle, setFocusTitle] = useState(false);
  const [ownerFilter, setOwnerFilter] = useState<string | null>(null);
  const { compact, modeLabelKey, cycle } = useCompactMode();

  // 人员名单：持久名单 + 任务里出现过的姓名（防止旧数据里的姓名丢失入口）
  const owners = useMemo(() => {
    const set = [...state.owners];
    for (const t of state.tasks) {
      if (t.owner && !set.includes(t.owner)) set.push(t.owner);
    }
    return set;
  }, [state.owners, state.tasks]);

  // 选择的人员若被删掉，自动回到「所有人」
  const activeOwner = ownerFilter && owners.includes(ownerFilter) ? ownerFilter : null;

  const visibleTasks = useMemo(
    () => (activeOwner ? state.tasks.filter((t) => t.owner === activeOwner) : state.tasks),
    [state.tasks, activeOwner],
  );

  const selected = state.tasks.find((t) => t.id === selectedId) ?? null;

  // 标题栏用「当前时刻正在计划中」的任务；每 15 秒重判一次，别等到刷新
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setClock(new Date());
    const id = window.setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);

  const nowTasks = useMemo(() => {
    const todayK = todayKey();
    const nowMin = clock.getHours() * 60 + clock.getMinutes();
    return state.tasks
      .filter((t) => {
        if (!t.title.trim()) return false;
        // 已完成（含填了实际结束）的不算
        if (t.status === "done" || t.actualEnd) return false;
        if (!t.plannedStart || !t.plannedStart.startsWith(todayK)) return false;
        const start = minutesOf(t.plannedStart);
        if (start === null || start > nowMin) return false;
        const end = minutesOf(t.plannedEnd);
        return end !== null ? nowMin < end : nowMin < start + POINT_TASK_WINDOW_MIN;
      })
      .sort((a, b) => (a.plannedStart ?? "").localeCompare(b.plannedStart ?? ""));
  }, [state.tasks, clock]);

  const nowNames = nowTasks.map((t) => t.title.trim());
  useDocumentTitle(
    nowNames.length > 0
      ? t("app.docTitleWith", { names: nowNames.join(" / ") })
      : t("app.docTitle"),
    {
      forceScroll: nowNames.length >= 2 && nowNames.join("").length > 12,
      fallback: t("app.docTitle"),
      windowChars: locale === "en" ? 38 : 22,
    },
  );

  // 新建后完全没改过的任务，关闭面板时直接丢弃，不留"未命名任务"
  const pristineRef = useRef<Map<string, string>>(new Map());
  const snapshot = (t: (typeof state.tasks)[number]) =>
    JSON.stringify([
      t.title.trim(),
      t.notes,
      t.plannedStart,
      t.plannedEnd,
      t.actualStart,
      t.actualEnd,
      t.listId,
      t.priority,
      t.status,
      t.completedAt,
    ]);

  function discardPristine(id: string | null) {
    if (!id) return;
    const snap = pristineRef.current.get(id);
    if (!snap) return;
    pristineRef.current.delete(id);
    const task = state.tasks.find((t) => t.id === id);
    if (task && snapshot(task) === snap) dispatch({ type: "deleteTask", id });
  }

  function selectTask(id: string | null) {
    if (id !== selectedId) discardPristine(selectedId);
    setFocusTitle(false);
    setSelectedId(id);
  }

  // Esc 收起抽屉 / 统计浮层
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSidebarOpen(false);
      setStatsOpen(false);
      setListsOpen(false);
      setOwnersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function quickAdd(title: string) {
    const task = newTask({ title, status: "inbox", owner: ownerFilter });
    dispatch({ type: "addTask", task });
  }

  function createEmpty() {
    const task = newTask({ title: "", status: "todo", owner: ownerFilter });
    dispatch({ type: "addTask", task });
    pristineRef.current.set(task.id, snapshot(task));
    setFocusTitle(true);
    setSelectedId(task.id);
  }

  function createAt(minute: number, title?: string) {
    const d = startOfDayKey(dayKey);
    d.setMinutes(Math.round(minute / 5) * 5, 0, 0);
    const start = toLocalInput(d);
    const task = newTask({
      title: title ?? "",
      status: "todo",
      owner: ownerFilter,
      plannedStart: start,
      plannedEnd: shiftTime(start, state.settings.defaultDuration),
    });
    dispatch({ type: "addTask", task });
    // 从时间轴空白处新建：面板已带计划时间，不需要抢焦点
    setFocusTitle(!title);
    setSelectedId(task.id);
  }

  if (!dayKey) {
    return <div className="h-screen bg-paper" />;
  }

  const sidebar = (
    <TaskSidebar
      tasks={visibleTasks}
      lists={state.lists}
      showOwner={!activeOwner}
      dayKey={dayKey}
      selectedId={selectedId}
      onSelect={(id) => {
        selectTask(id);
        if (compact) setSidebarOpen(false);
      }}
      onQuickAdd={quickAdd}
      onToggleDone={(id) => dispatch({ type: "toggleDone", id })}
    />
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TopBar
        dayKey={dayKey}
        onDayChange={setDayKey}
        onNewTask={() => createEmpty()}
        compact={compact}
        modeLabelKey={modeLabelKey}
        onCycleMode={cycle}
        onOpenSidebar={() => setSidebarOpen((v) => !v)}
        statsOpen={statsOpen}
        onToggleStats={() => setStatsOpen((v) => !v)}
        onOpenLists={() => setListsOpen(true)}
        onOpenOwners={() => setOwnersOpen(true)}
        onOpenReasons={() => setReasonsOpen(true)}
        owners={owners}
        ownerFilter={activeOwner}
        onOwnerChange={(name) => {
          // 切换人员会改变可见任务，先收起当前抽屉，避免编辑到被筛掉的任务
          selectTask(null);
          setOwnerFilter(name);
        }}
      />

      <div className="relative flex min-h-0 flex-1">
        {compact ? (
          <>
            {sidebarOpen && (
              <div
                role="button"
                tabIndex={-1}
                aria-label={t("common.close")}
                onClick={() => setSidebarOpen(false)}
                className="absolute inset-0 z-30 bg-ink/25"
              />
            )}
            <div
              // 用内联 transform：Tailwind v4 的 translate-x-* 编译成单独的 translate 属性，
              // Chromium 91 不支持，会让面板"收不起来"
              className="absolute inset-y-0 left-0 z-40 flex w-[min(420px,88vw)] flex-col border-r border-line bg-paper shadow-[12px_0_34px_-18px_rgba(0,0,0,0.35)]"
              style={{
                transform: sidebarOpen ? "translateX(0)" : "translateX(-100%)",
                transition: "transform 200ms ease",
                willChange: "transform",
              }}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-softline px-3 py-2">
                <span className="text-[16.5px] font-medium text-ink-soft">{t("sidebar.panel")}</span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="rounded-md border border-line px-3 py-1.5 text-[16.5px] text-muted transition hover:border-accent/40 hover:text-accent"
                >
                  {t("sidebar.collapse")}
                </button>
              </div>
              {sidebar}
            </div>
          </>
        ) : (
          sidebar
        )}

        <Timeline
          dayKey={dayKey}
          todayKey={todayKey()}
          tasks={visibleTasks}
          lists={state.lists}
          selectedId={selectedId}
          onSelect={(id) => selectTask(id)}
          onCreateAt={createAt}
          compact={compact}
          statsOpen={statsOpen}
        />
      </div>

      <TaskDrawer
        key={selected?.id ?? "empty"}
        task={selected}
        lists={state.lists}
        owners={owners}
        focusTitle={focusTitle}
        onClose={() => {
          setFocusTitle(false);
          selectTask(null);
        }}
      />

      <ListManager open={listsOpen} onClose={() => setListsOpen(false)} />

      <OwnerManager open={ownersOpen} onClose={() => setOwnersOpen(false)} />

      <InterruptReasonManager open={reasonsOpen} onClose={() => setReasonsOpen(false)} />

      <SoftKeyboard enabled={compact} />
    </div>
  );
}







