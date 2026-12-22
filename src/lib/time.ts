export const DAY_MIN = 1440;

const DAY_NAMES_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type LocaleLike = "zh" | "en";

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Date -> 本地 `YYYY-MM-DDTHH:mm` */
export function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 本地 `YYYY-MM-DDTHH:mm` -> Date（不经过 UTC，避免偏移） */
export function parseLocal(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayKey(): string {
  return dateKey(new Date());
}

export function startOfDayKey(key: string): Date {
  const d = parseLocal(`${key}T00:00`);
  return d ?? new Date();
}

export function addDaysKey(key: string, n: number): string {
  const d = startOfDayKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function weekdayName(key: string, locale: LocaleLike = "zh"): string {
  const d = startOfDayKey(key).getDay();
  return (locale === "en" ? DAY_NAMES_EN : DAY_NAMES_ZH)[d];
}

/** 分钟数（可 >=1440）-> `09:30`，跨日自动归一；1440 显示为 `24:00` */
export function fmtHM(min: number): string {
  const rounded = Math.round(min);
  if (rounded === DAY_MIN) return "24:00";
  const m = ((rounded % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/** 时长 -> `2h30m` / `45m` */
export function fmtDur(min: number): string {
  const total = Math.max(0, Math.round(min));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h && m) return `${h}h${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

export function nowMinuteOfDay(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

/** 当前时刻的本地串，用于「进行中」任务的开放式区间 */
export function isoNow(): string {
  return toLocalInput(new Date());
}

/** 导出文件名用时间戳：`2026-11-26-2140`（不含冒号，Windows 可存） */
export function fileStamp(d: Date = new Date()): string {
  return `${dateKey(d)}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
}

/** 给某个时刻加上分钟数，返回本地串 */
export function shiftTime(value: string | null, minutes: number): string | null {
  const d = parseLocal(value);
  if (!d) return null;
  d.setMinutes(d.getMinutes() + minutes);
  return toLocalInput(d);
}

export function minuteGap(a: string | null, b: string | null): number | null {
  const da = parseLocal(a);
  const db = parseLocal(b);
  if (!da || !db) return null;
  return (db.getTime() - da.getTime()) / 60000;
}

export function shortDate(key: string, locale: LocaleLike = "zh"): string {
  const d = startOfDayKey(key);
  if (locale === "en") {
    return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]} ${d.getDate()}`;
  }
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
