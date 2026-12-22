export type PomodoroStatus = "running" | "completed" | "interrupted" | "cancelled";

import type { Locale } from "./i18n";

export interface Pomodoro {
  id: string;
  taskId: string | null;
  owner: string | null;
  label: string;
  plannedMin: number;
  /** 本地展示用 ISO（UTC）绝对时间 */
  startedAt: string;
  endsAt: string;
  endedAt: string | null;
  focusSec: number;
  status: PomodoroStatus;
  /** 打断原因，多个用「,」连接 */
  reason: string | null;
  reasonNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PomodoroStats {
  completed: number;
  interrupted: number;
  cancelled: number;
  /** 完成 + 被打断 的实际专注分钟（四舍五入） */
  focusMin: number;
  /** 中断率：被打断 /（完成 + 被打断），0–1 */
  interruptRate: number;
  topReasons: { reason: string; count: number }[];
}

export const PRESET_MINUTES = [15, 30, 45, 60];
export const MIN_MINUTES = 15;
export const MAX_MINUTES = 120;

export const INTERRUPT_REASONS = [
  "会议",
  "电话",
  "他人打断",
  "临时任务插队",
  "身体原因",
  "走神分心",
  "环境干扰",
];

/** 状态 → 文案 key（显示处统一走 t()） */
export const POMO_STATUS_KEY: Record<PomodoroStatus, string> = {
  running: "pomo.status.running",
  completed: "pomo.status.completed",
  interrupted: "pomo.status.interrupted",
  cancelled: "pomo.status.cancelled",
};

/** 秒 → mm:ss（超过一小时用 h:mm:ss） */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function splitReasons(reason: string | null): string[] {
  if (!reason) return [];
  return reason
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function hhmm(iso: string | null): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function dateLabel(iso: string, locale: Locale = "zh"): string {
  const d = new Date(iso);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  if (sameDay) return locale === "en" ? "Today" : "今天";
  if (locale === "en") {
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  }
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function clampMinutes(v: number): number {
  if (!Number.isFinite(v)) return 25;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(v)));
}