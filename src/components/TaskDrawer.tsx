"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Task, TaskList, TaskStatus } from "@/lib/types";
import { STATUS_KEY } from "@/lib/i18n";
import { DateTimePicker } from "./ui/DateTimePicker";
import { useStore } from "@/store/store";
import { fmtDur, minuteGap, shiftTime, toLocalInput } from "@/lib/time";
import { useI18n } from "./I18nProvider";

const STATUSES: TaskStatus[] = ["inbox", "todo", "doing", "done"];
const QUICK_DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];

type FieldError = { field: "planned" | "actual"; msg: string } | null;

function validate(task: Task, t: (key: string) => string): FieldError {
  const planned = minuteGap(task.plannedStart, task.plannedEnd);
  if (planned !== null && planned <= 0)
    return { field: "planned", msg: t("drawer.errPlanned") };
  const actual = minuteGap(task.actualStart, task.actualEnd);
  if (actual !== null && actual <= 0)
    return { field: "actual", msg: t("drawer.errActual") };
  return null;
}

interface Props {
  task: Task | null;
  lists: TaskList[];
  /** 人员名单（用于所属人输入联想） */
  owners?: string[];
  onClose: () => void;
  /** 新建任务时把光标直接放进标题框，省去再点一下 */
  focusTitle?: boolean;
  /** 是否是刚新建、还没落定的任务：决定标题显示「新建任务」还是「编辑任务」 */
  isNew?: boolean;
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <label className="mb-1 block text-[16.5px] text-muted">{children}</label>;
}

export function TaskDrawer({
  task,
  lists,
  owners = [],
  onClose,
  focusTitle = false,
  isNew = false,
}: Props) {
  const { dispatch } = useStore();
  const { t } = useI18n();
  const [draft, setDraft] = useState<Task | null>(task);
  const [error, setError] = useState<FieldError>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // 顶部保存状态；存 key 而不是成品文案，切语言时能跟着变
  const [copyState, setCopyState] = useState<{ key: string; vars?: Record<string, string> }>({
    key: "drawer.saved",
  });
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!task || !focusTitle) return;
    // 等面板渲染完成再聚焦，焦点一落，软键盘就会自动弹出
    const timer = window.setTimeout(() => {
      const el = titleRef.current;
      if (!el) return;
      el.focus();
      // 有的环境里程序化 focus 不发 focusin，补一发让软键盘可靠弹出
      el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    }, 60);
    return () => window.clearTimeout(timer);
  }, [task, focusTitle]);

  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [task, onClose]);

  if (!task || !draft) return null;

  function patch(p: Partial<Task>) {
    if (!draft) return;
    const applied: Partial<Task> = { ...p };

    if (p.plannedEnd && !draft.plannedStart) {
      applied.plannedStart = shiftTime(p.plannedEnd, -60);
    }
    if (p.status !== undefined) {
      applied.completedAt =
        p.status === "done" ? draft.completedAt ?? new Date().toISOString() : null;
    }
    if (p.title !== undefined) {
      const trimmed = p.title.trim();
      if (!trimmed) {
        setDraft({ ...draft, title: p.title });
        return;
      }
    }
    // 填了"实际结束"就当作任务完成；清空则回退（只在状态不是手动改的时候生效）
    if (p.actualEnd !== undefined && p.status === undefined) {
      if (p.actualEnd) {
        applied.status = "done";
        applied.completedAt = p.actualEnd;
      } else if (draft.status === "done" && draft.completedAt && draft.completedAt === draft.actualEnd) {
        applied.status = "todo";
        applied.completedAt = null;
      }
    }

    const next: Task = { ...draft, ...applied };
    setDraft(next);
    const err = validate(next, t);
    setError(err);
    if (err) {
      setCopyState({ key: "drawer.unsaved" });
      return;
    }
    dispatch({ type: "updateTask", id: next.id, patch: applied });
    setCopyState({ key: "drawer.savedAt", vars: { time: new Date().toTimeString().slice(0, 5) } });
  }

  const plannedMin = minuteGap(draft.plannedStart, draft.plannedEnd);
  const actualMin = minuteGap(draft.actualStart, draft.actualEnd);
  const plannedOnlyPoint = draft.plannedStart !== null && draft.plannedEnd === null;

  return (
    <>
      {/* 点击面板外任意位置关闭 */}
      <button
        type="button"
        aria-label={t("common.close")}
        onClick={onClose}
        className="fixed inset-0 z-30 cursor-default bg-transparent"
      />
      <div className="fixed right-0 top-0 z-40 flex h-screen w-[560px] flex-col border-l border-line bg-panel shadow-[-16px_0_44px_-20px_rgba(20,20,20,0.28)]">
      <div className="flex shrink-0 items-center justify-between border-b border-softline px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[16.5px] tracking-[0.12em] text-faint">
            {isNew ? t("drawer.new") : t("drawer.edit")}
          </span>
          <span className="num text-[15px] text-faint">{t(copyState.key, copyState.vars)}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-md px-2 py-1 text-[24px] leading-none text-muted transition hover:bg-paper hover:text-ink"
        >
          ×
        </button>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <input
          ref={titleRef}
          value={draft.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder={t("drawer.titlePlaceholder")}
          className="w-full border-b border-softline bg-transparent pb-2 text-[25.5px] font-medium text-ink outline-none placeholder:text-faint focus:border-accent/50"
        />

        <div className="mt-4 flex flex-wrap gap-1.5">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => patch({ status: s })}
              className={`rounded-full border px-2.5 py-1 text-[16.5px] transition ${
                draft.status === s
                  ? "border-accent bg-accent text-white"
                  : "border-line bg-panel text-ink-soft hover:border-accent/50"
              }`}
            >
              {t(STATUS_KEY[s])}
            </button>
          ))}
        </div>

        {/* 计划时间 */}
        <div className="mt-5 rounded-xl border border-line bg-paper/50 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[16.5px] font-medium tracking-[0.08em] text-accent">
              {t("drawer.planned")}
            </span>
            {plannedMin !== null && (
              <span className="num rounded-full bg-panel px-2 py-0.5 text-[15px] text-ink-soft">
                {fmtDur(plannedMin)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <FieldLabel>{t("drawer.start")}</FieldLabel>
              <DateTimePicker
                value={draft.plannedStart}
                onChange={(v) => patch({ plannedStart: v })}
                placeholder={t("common.unscheduled")}
                ariaLabel={t("drawer.plannedStart")}
                invalid={error?.field === "planned"}
              />
            </div>
            <div>
              <FieldLabel>{t("drawer.end")}</FieldLabel>
              <DateTimePicker
                value={draft.plannedEnd}
                onChange={(v) => patch({ plannedEnd: v })}
                placeholder={t("drawer.plannedEndHint")}
                ariaLabel={t("drawer.plannedEnd")}
                invalid={error?.field === "planned"}
              />
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[15px] text-faint">{t("drawer.duration")}</span>
            {QUICK_DURATIONS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  const base =
                    draft.plannedStart ?? toLocalInput(new Date());
                  patch({
                    plannedStart: base,
                    plannedEnd: shiftTime(base, m),
                  });
                }}
                className="num rounded-md border border-line bg-panel px-1.5 py-0.5 text-[15px] text-ink-soft transition hover:border-accent/50 hover:text-accent"
              >
                {m}m
              </button>
            ))}
            {draft.plannedEnd && (
              <button
                type="button"
                onClick={() => patch({ plannedEnd: null })}
                className="ml-auto text-[15px] text-danger hover:underline"
              >
                {t("drawer.clearEnd")}
              </button>
            )}
          </div>

          {error?.field === "planned" && (
            <p className="mt-2 rounded-md bg-danger-soft px-2 py-1 text-[15px] text-danger">
              {error.msg}
            </p>
          )}

          {plannedOnlyPoint && (
            <p className="mt-2 text-[15px] leading-relaxed text-faint">
              {t("drawer.pointHint")}
            </p>
          )}
        </div>

        {/* 实际时间 */}
        <div className="mt-3 rounded-xl border border-line bg-paper/50 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[16.5px] font-medium tracking-[0.08em] text-ink-soft">
              {t("drawer.actual")}
            </span>
            {actualMin !== null && (
              <span className="num rounded-full bg-panel px-2 py-0.5 text-[15px] text-ink-soft">
                {fmtDur(actualMin)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <FieldLabel>{t("drawer.start")}</FieldLabel>
              <DateTimePicker
                value={draft.actualStart}
                onChange={(v) => patch({ actualStart: v })}
                placeholder={t("drawer.actualHint")}
                ariaLabel={t("drawer.actualStart")}
                invalid={error?.field === "actual"}
              />
            </div>
            <div>
              <FieldLabel>{t("drawer.end")}</FieldLabel>
              <DateTimePicker
                value={draft.actualEnd}
                onChange={(v) => patch({ actualEnd: v })}
                placeholder={t("drawer.actualHint")}
                ariaLabel={t("drawer.actualEnd")}
                invalid={error?.field === "actual"}
              />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[15px] text-faint">
            <button
              type="button"
              onClick={() => {
                const now = toLocalInput(new Date());
                patch({ actualStart: now, actualEnd: null });
              }}
              className="rounded border border-line bg-panel px-1.5 py-0.5 text-ink-soft transition hover:border-accent/50"
            >
              {t("drawer.startNow")}
            </button>
            <button
              type="button"
              onClick={() => patch({ actualEnd: toLocalInput(new Date()) })}
              className="rounded border border-line bg-panel px-1.5 py-0.5 text-ink-soft transition hover:border-accent/50"
            >
              {t("drawer.endNow")}
            </button>
            {(draft.actualStart || draft.actualEnd) && (
              <button
                type="button"
                onClick={() => patch({ actualStart: null, actualEnd: null })}
                className="ml-auto text-danger hover:underline"
              >
                {t("drawer.clear")}
              </button>
            )}
          </div>
          {plannedMin !== null && actualMin !== null && (
            <div className="mt-2 flex items-baseline gap-2 border-t border-softline pt-2 text-[16.5px]">
              <span className="text-faint">{t("drawer.vsPlanned")}</span>
              <span className="num font-medium text-ink-soft">
                {actualMin - plannedMin === 0
                  ? t("drawer.even")
                  : `${actualMin - plannedMin > 0 ? t("drawer.over") : t("drawer.under")} ${fmtDur(
                      Math.abs(actualMin - plannedMin),
                    )}`}
              </span>
            </div>
          )}
        </div>

        {error?.field === "actual" && (
          <p className="mt-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-[16.5px] text-danger">
            {error.msg}
          </p>
        )}

        {/* 属性 */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div>
            <FieldLabel>{t("drawer.list")}</FieldLabel>
            <select
              value={draft.listId ?? ""}
              onChange={(e) => patch({ listId: e.target.value || null })}
              className="w-full rounded-lg border border-line bg-panel px-2.5 py-2 text-[18px] outline-none focus:border-accent/50"
            >
              <option value="">{t("drawer.noList")}</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>{t("drawer.priority")}</FieldLabel>
            <select
              value={draft.priority}
              onChange={(e) =>
                patch({ priority: Number(e.target.value) as Task["priority"] })
              }
              className="w-full rounded-lg border border-line bg-panel px-2.5 py-2 text-[18px] outline-none focus:border-accent/50"
            >
              <option value={0}>{t("common.none")}</option>
              <option value={1}>{t("drawer.prio0")}</option>
              <option value={2}>P1</option>
              <option value={3}>P2</option>
            </select>
          </div>
        </div>

        {/* 所属人 */}
        <div className="mt-2">
          <FieldLabel>{t("drawer.owner")}</FieldLabel>
          <select
            value={draft.owner ?? ""}
            onChange={(e) => patch({ owner: e.target.value || null })}
            aria-label={t("drawer.owner")}
            className="w-full rounded-lg border border-line bg-panel px-2.5 py-2 text-[18px] text-ink outline-none focus:border-accent/50"
          >
            <option value="">{t("drawer.unassigned")}</option>
            {owners.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {draft.owner && !owners.includes(draft.owner) && (
              <option value={draft.owner}>{draft.owner}</option>
            )}
          </select>
        </div>

        <div className="mt-4">
          <FieldLabel>{t("drawer.notes")}</FieldLabel>
          <textarea
            value={draft.notes}
            onChange={(e) => patch({ notes: e.target.value })}
            rows={3}
            placeholder={t("drawer.notesPlaceholder")}
            className="w-full resize-none rounded-lg border border-line bg-panel px-2.5 py-2 text-[18px] leading-relaxed outline-none placeholder:text-faint focus:border-accent/50"
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-softline px-5 py-3">
        <button
          type="button"
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true);
              return;
            }
            dispatch({ type: "deleteTask", id: draft.id });
            onClose();
          }}
          onBlur={() => setConfirmDelete(false)}
          className={`rounded-lg px-3 py-1.5 text-[16.5px] transition ${
            confirmDelete
              ? "bg-danger text-white"
              : "text-danger hover:bg-danger-soft"
          }`}
        >
          {confirmDelete ? t("drawer.deleteConfirm") : t("drawer.deleteTask")}
        </button>

        <button
          type="button"
          onClick={() => {
            if (draft.status === "done") patch({ status: "todo" });
            else patch({ status: "done" });
          }}
          className="rounded-lg border border-accent/40 bg-accent-soft px-3.5 py-1.5 text-[16.5px] font-medium text-accent transition hover:bg-accent hover:text-white"
        >
          {draft.status === "done" ? t("drawer.markUndone") : t("drawer.markDone")}
        </button>
      </div>
      </div>
    </>
  );
}



