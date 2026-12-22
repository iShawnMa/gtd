"use client";

import { useMemo, useState } from "react";
import type { Task, TaskList } from "@/lib/types";
import { fmtDur, minuteGap } from "@/lib/time";
import { taskTitle } from "@/lib/task-title";
import {
  DEFAULT_LIST_COLOR,
  PRIORITY_LABEL,
  TASK_HUES,
  hueMapOf,
  type TaskHue,
  withAlpha,
} from "@/lib/color";
import { useI18n } from "./I18nProvider";

interface Props {
  /** 选「所有人」时显示任务所属人 */
  showOwner?: boolean;
  tasks: Task[];
  lists: TaskList[];
  dayKey: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onQuickAdd: (title: string) => void;
  onToggleDone: (id: string) => void;
}

function timeChip(task: Task, dayKey: string, pointLabel: string): string | null {
  if (!task.plannedStart) return null;
  const key = task.plannedStart.slice(0, 10);
  const datePrefix =
    key === dayKey
      ? ""
      : `${parseInt(key.slice(5, 7), 10)}/${parseInt(key.slice(8, 10), 10)} `;
  const hm = task.plannedStart.slice(11, 16);
  if (!task.plannedEnd) return `${datePrefix}${pointLabel.replace("{time}", hm)}`;
  const mins = minuteGap(task.plannedStart, task.plannedEnd) ?? 0;
  return `${datePrefix}${task.plannedStart.slice(11, 16)}–${task.plannedEnd.slice(11, 16)} · ${fmtDur(mins)}`;
}

function TaskRow({
  task,
  lists,
  showOwner,
  dayKey,
  hue,
  selected,
  onSelect,
  onToggleDone,
}: {
  task: Task;
  lists: TaskList[];
  showOwner: boolean;
  dayKey: string;
  hue: TaskHue;
  selected: boolean;
  onSelect: () => void;
  onToggleDone: () => void;
}) {
  const list = lists.find((l) => l.id === task.listId);
  const color = list?.color ?? DEFAULT_LIST_COLOR;
  const done = task.status === "done";
  const { locale, t } = useI18n();
  const chip = timeChip(task, dayKey, t("sidebar.pointChip"));

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group relative cursor-pointer rounded-lg border px-2.5 py-2 transition ${
        selected
          ? "border-accent/45 bg-accent-soft/60"
          : "border-transparent hover:border-line hover:bg-paper/70"
      }`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label={done ? t("sidebar.markUndone") : t("sidebar.markDone")}
          onClick={(e) => {
            e.stopPropagation();
            onToggleDone();
          }}
          className={`mt-[3px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border transition ${
            done ? "border-accent bg-accent text-white" : "border-line hover:border-accent"
          }`}
        >
          {done && (
            <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
              <path d="M1.5 5.2l2.2 2.3L8.5 2.6" stroke="currentColor" strokeWidth="1.4" fill="none" />
            </svg>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1.5">
            {done && (() => {
              return (
                <span
                  aria-hidden
                  className="mt-[7px] h-[11px] w-[11px] shrink-0 rounded-[3px] border"
                  style={{ background: hue.bg, borderColor: hue.edge }}
                />
              );
            })()}
            <span
              className={`truncate text-[19.5px] leading-[31.5px] ${
                done ? "text-muted line-through" : "text-ink"
              }`}
            >
              {taskTitle(task.title, locale)}
            </span>
            {task.priority > 0 && (
              <span
                className="num mt-[4px] shrink-0 rounded px-1 text-[13.5px] font-medium"
                style={{
                  color: color,
                  background: withAlpha(color, 0.12),
                }}
              >
                {PRIORITY_LABEL[task.priority]}
              </span>
            )}
          </div>

          {(chip || list || (showOwner && task.owner)) && (
            <div className="mt-0.5 flex items-center gap-1.5 text-[16.5px]">
              {chip ? (
                <span className="num truncate text-ink-soft">{chip}</span>
              ) : (
                <span className="rounded-full border border-dashed border-line px-1.5 text-[15px] text-faint">
                  {t("common.unscheduled")}
                </span>
              )}
              {showOwner && task.owner && (
                <span className="flex shrink-0 items-center gap-1 text-faint">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden
                  >
                    <circle cx="12" cy="8" r="3.4" />
                    <path d="M5 19.5c1.4-3.3 3.9-4.8 7-4.8s5.6 1.5 7 4.8" />
                  </svg>
                  {task.owner}
                </span>
              )}
              {list && (
                <span className="flex shrink-0 items-center gap-1 text-faint">
                  <span
                    className="h-[5px] w-[5px] rounded-full"
                    style={{ background: color }}
                  />
                  {list.name}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TaskSidebar({
  showOwner = false,
  tasks,
  lists,
  dayKey,
  selectedId,
  onSelect,
  onQuickAdd,
  onToggleDone,
}: Props) {
  const [draft, setDraft] = useState("");
  const [showEarlier, setShowEarlier] = useState(false);
  const hues = useMemo(() => hueMapOf(tasks), [tasks]);
  const { t } = useI18n();

  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");

  // 非当日的已完成默认收起：只看当前选中日期完成的，其余折叠
  const doneDateOf = (t: Task) =>
    (t.actualEnd ?? t.completedAt ?? t.plannedEnd ?? t.plannedStart ?? t.updatedAt ?? "").slice(0, 10);
  const doneOnDay = done
    .filter((t) => doneDateOf(t) === dayKey)
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const doneEarlier = done
    .filter((t) => doneDateOf(t) !== dayKey)
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));

  const dayStart = (t: Task) => t.plannedStart?.slice(0, 10) === dayKey;
  const sortedOpen = [...open].sort((a, b) => {
    const ra = dayStart(a) ? 0 : a.plannedStart ? 2 : 1;
    const rb = dayStart(b) ? 0 : b.plannedStart ? 2 : 1;
    if (ra !== rb) return ra - rb;
    if (ra === 0) return (a.plannedStart ?? "").localeCompare(b.plannedStart ?? "");
    return b.createdAt.localeCompare(a.createdAt);
  });

  function submit() {
    const title = draft.trim();
    if (!title) return;
    onQuickAdd(title);
    setDraft("");
  }

  return (
    <aside className="flex min-h-0 w-[min(420px,42vw)] shrink-0 flex-col bg-paper">
      <div className="shrink-0 px-4 pb-2 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <h1 className="text-[19.5px] font-semibold tracking-wide">{t("sidebar.title")}</h1>
          <span className="num text-[16.5px] text-faint">
            {t("sidebar.counts", { open: open.length, done: doneOnDay.length })}
          </span>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-2 focus-within:border-accent/50">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="text-faint">
            <path d="M6 1.5v9M1.5 6h9" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
            placeholder={t("sidebar.quickAdd")}
            className="w-full bg-transparent text-[18px] text-ink outline-none placeholder:text-faint"
          />
        </div>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        <div className="mb-1 mt-2 flex items-center justify-between px-1">
          <span className="text-[15px] tracking-[0.12em] text-faint">{t("sidebar.openHeading")}</span>
          {open.some((task) => task.status === "inbox") && (
            <span className="num rounded-full bg-panel px-1.5 text-[15px] text-muted">
              {t("sidebar.inbox", { n: open.filter((task) => task.status === "inbox").length })}
            </span>
          )}
        </div>

        {sortedOpen.length === 0 && (
          <p className="px-1 py-3 text-[16.5px] text-faint">{t("sidebar.allClear")}</p>
        )}

        <div className="space-y-0.5">
          {sortedOpen.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              lists={lists}
              showOwner={showOwner}
              dayKey={dayKey}
              hue={hues.get(task.id) ?? TASK_HUES[0]}
              selected={task.id === selectedId}
              onSelect={() => onSelect(task.id)}
              onToggleDone={() => onToggleDone(task.id)}
            />
          ))}
        </div>

        {doneOnDay.length > 0 && (
          <>
            <div className="mt-4 flex items-center justify-between px-1 text-[15px] tracking-[0.12em] text-faint">
              <span>{t("sidebar.doneToday")}</span>
              <span className="num">{doneOnDay.length}</span>
            </div>
            <div className="mt-1 space-y-0.5">
              {doneOnDay.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  lists={lists}
                  showOwner={showOwner}
                  dayKey={dayKey}
                  hue={hues.get(task.id) ?? TASK_HUES[0]}
                  selected={task.id === selectedId}
                  onSelect={() => onSelect(task.id)}
                  onToggleDone={() => onToggleDone(task.id)}
                />
              ))}
            </div>
          </>
        )}

        {doneEarlier.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowEarlier((v) => !v)}
              className="mt-3 flex w-full items-center justify-between rounded-md px-1 py-1 text-[15px] tracking-[0.12em] text-faint transition hover:text-muted"
            >
              <span>{showEarlier ? t("sidebar.collapseEarlier") : t("sidebar.showEarlier", { n: doneEarlier.length })}</span>
              <span className="num">{showEarlier ? "▾" : "▸"}</span>
            </button>
            {showEarlier && (
              <div className="mt-1 space-y-0.5">
                {doneEarlier.slice(0, 20).map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    lists={lists}
                    showOwner={showOwner}
                    dayKey={dayKey}
                    hue={hues.get(task.id) ?? TASK_HUES[0]}
                    selected={task.id === selectedId}
                    onSelect={() => onSelect(task.id)}
                    onToggleDone={() => onToggleDone(task.id)}
                  />
                ))}
                {doneEarlier.length > 20 && (
                  <p className="px-2 pt-1 text-[15px] text-faint">
                     {t("sidebar.earlierLimit", { n: doneEarlier.length })}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}








