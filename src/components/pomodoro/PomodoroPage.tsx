"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiUrl } from "@/lib/api";
import {
  DEFAULT_INTERRUPT_REASONS,
  MAX_MINUTES,
  MIN_MINUTES,
  PRESET_MINUTES,
  POMO_STATUS_KEY,
  clampMinutes,
  dateLabel,
  fmtClock,
  hhmm,
  sanitizeReasons,
  splitReasons,
  type Pomodoro,
  type PomodoroStats,
  type PomodoroStatus,
} from "@/lib/pomodoro";
import { translateReason } from "@/lib/i18n";
import { useI18n } from "../I18nProvider";
import { InterruptSheet } from "./InterruptSheet";
import { InterruptReasonManager } from "./InterruptReasonManager";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

const LS_ACTIVE = "gtd.pomo.current";
const LS_MINUTES = "gtd.pomo.minutes";

/** 与看板顶栏系统菜单同一个齿轮图标 */
const GEAR_PATH =
  "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z";

type Active = {
  id: string;
  startedAt: string;
  endsAt: string;
  plannedMin: number;
  label: string;
};

type RangeKey = "today" | "7d" | "all";

const RANGE_KEY: Record<RangeKey, string> = {
  today: "pomo.range.today",
  "7d": "pomo.range.7d",
  all: "pomo.range.all",
};

function rangeParams(range: RangeKey): { from?: string; to?: string } {
  const now = new Date();
  if (range === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      from: start.toISOString(),
      to: new Date(start.getTime() + 86_400_000 - 1).toISOString(),
    };
  }
  if (range === "7d") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - 6);
    return {
      from: start.toISOString(),
      to: new Date(now.getTime() + 3_600_000).toISOString(),
    };
  }
  return {};
}

function writeStoredActive(a: Active | null) {
  try {
    if (a) localStorage.setItem(LS_ACTIVE, JSON.stringify(a));
    else localStorage.removeItem(LS_ACTIVE);
  } catch {
    // 隐私模式禁用 localStorage 时忽略
  }
}

/** 结束时响两下，不依赖任何外部音频文件 */
function beep() {
  try {
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.34].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.3);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    // 浏览器策略拒绝自动播放时静默
  }
}

export function PomodoroPage() {
  const { locale, t } = useI18n();
  const [owners, setOwners] = useState<string[]>([]);
  const [reasons, setReasons] = useState<string[]>([]);
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(() => {
    if (typeof window === "undefined") return 30;
    const saved = Number(localStorage.getItem(LS_MINUTES));
    return saved >= MIN_MINUTES && saved <= MAX_MINUTES ? saved : 30;
  });
  const [customText, setCustomText] = useState("");
  const [label, setLabel] = useState("");
  const [active, setActive] = useState<Active | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [skewMs, setSkewMs] = useState(0);
  const [records, setRecords] = useState<Pomodoro[]>([]);
  const [stats, setStats] = useState<PomodoroStats | null>(null);
  const [range, setRange] = useState<RangeKey>("today");
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // 服务端与本地时钟的偏差：只在事件/异步回调里写，渲染只读 skewMs
  const skewRef = useRef(0);
  const finishingRef = useRef(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(apiUrl("/api/state"), { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          state?: { owners?: string[]; settings?: { interruptReasons?: string[] } } | null;
        };
        setOwners(data.state?.owners ?? []);
        setReasons(sanitizeReasons(data.state?.settings?.interruptReasons));
      } catch {
        // 人员/原因列表拿不到不影响计时（原因回落到内置默认值）
      }
    })();
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 250);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 3000);
    return () => window.clearTimeout(t);
  }, [msg]);

  // 系统菜单：点外面（或按 Esc）收起
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  /**
   * 保存打断原因：先取最新的整份状态再合并 settings，
   * 避免覆盖看板页同时写入的任务改动（整库覆盖写的接口只能整份提交）。
   */
  const saveReasons = useCallback(
    async (next: string[]) => {
      const clean = sanitizeReasons(next);
      setReasons(clean);
      try {
        const res = await fetch(apiUrl("/api/state"), {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
          setMsg(t("pomo.reasonsFailed"));
          return;
        }
        const data = (await res.json()) as { state?: Record<string, unknown> | null };
        if (!data.state) return;
        const current = data.state;
        const settings = (current.settings ?? {}) as Record<string, unknown>;
        const put = await fetch(apiUrl("/api/state"), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...current,
            settings: { ...settings, interruptReasons: clean },
            updatedAt: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!put.ok) setMsg(t("pomo.reasonsFailed"));
      } catch {
        setMsg(t("pomo.reasonsFailed"));
      }
    },
    [t],
  );

  const reload = useCallback(async () => {
    const params = new URLSearchParams();
    const { from, to } = rangeParams(range);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (ownerFilter) params.set("owner", ownerFilter);
    params.set("limit", "60");
    try {
      const res = await fetch(apiUrl(`/api/pomodoros?${params.toString()}`), {
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 401) setMsg(t("pomo.sessionExpired"));
        return;
      }
      const data = (await res.json()) as {
        items: Pomodoro[];
        stats: PomodoroStats;
        running: Pomodoro | null;
        serverNow: string;
      };
      skewRef.current = Date.parse(data.serverNow) - Date.now();
      setRecords(data.items ?? []);
      setStats(data.stats ?? null);

      if (data.running) {
        const next: Active = {
          id: data.running.id,
          startedAt: data.running.startedAt,
          endsAt: data.running.endsAt,
          plannedMin: data.running.plannedMin,
          label: data.running.label,
        };
        setActive(next);
        writeStoredActive(next);
      } else {
        setActive(null);
        writeStoredActive(null);
      }
    } catch {
      // 断网时保留本地视图
    }
  }, [range, ownerFilter, t]);

  useEffect(() => {
    // 放到下一轮事件循环，避免在 effect 内同步触发级联渲染
    const t = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(t);
  }, [reload]);

  const finish = useCallback(
    async (status: PomodoroStatus, reason?: string, note?: string) => {
      if (!active) return;
      const elapsedSec = Math.round(
        (Date.now() + skewRef.current - Date.parse(active.startedAt)) / 1000,
      );
      setBusy(true);
      try {
        const res = await fetch(apiUrl(`/api/pomodoros/${active.id}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            reason: reason ?? null,
            note: note ?? null,
            focusSec: status === "cancelled" ? 0 : elapsedSec,
          }),
        });
        if (!res.ok) {
          setMsg(t("pomo.saveFailed"));
        } else if (status === "completed") {
          beep();
          setMsg(t("pomo.doneMsg"));
        } else if (status === "interrupted") {
          setMsg(t("pomo.interruptMsg"));
        }
      } catch {
        setMsg(t("pomo.networkFailed"));
      } finally {
        setBusy(false);
      }
      setActive(null);
      writeStoredActive(null);
      void reload();
    },
    [active, reload, t],
  );

  // 到点自动完成（用绝对时间判断，切标签/休眠都不漂）
  useEffect(() => {
    if (!active || finishingRef.current) return;
    if (now + skewRef.current < Date.parse(active.endsAt)) return;
    finishingRef.current = true;
    void finish("completed").finally(() => {
      finishingRef.current = false;
    });
  }, [active, now, finish]);

  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(apiUrl("/api/pomodoros"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plannedMin: minutes, owner: ownerFilter, label }),
      });
      const data = (await res.json()) as {
        record?: Pomodoro;
        running?: Pomodoro | null;
        serverNow?: string;
        error?: string;
      };
      if (res.status === 409 && data.running) {
        const next: Active = {
          id: data.running.id,
          startedAt: data.running.startedAt,
          endsAt: data.running.endsAt,
          plannedMin: data.running.plannedMin,
          label: data.running.label,
        };
        setActive(next);
        writeStoredActive(next);
        setMsg(t("pomo.resumed"));
        await reload();
        return;
      }
      if (!res.ok || !data.record) {
        setMsg(t("pomo.startFailed"));
        return;
      }
      if (data.serverNow) {
        skewRef.current = Date.parse(data.serverNow) - Date.now();
        setSkewMs(skewRef.current);
      }
      const next: Active = {
        id: data.record.id,
        startedAt: data.record.startedAt,
        endsAt: data.record.endsAt,
        plannedMin: data.record.plannedMin,
        label: data.record.label,
      };
      setActive(next);
      writeStoredActive(next);
      setLabel("");
      localStorage.setItem(LS_MINUTES, String(minutes));
      await reload();
    } catch {
      setMsg(t("pomo.networkStart"));
    } finally {
      setBusy(false);
    }
  }

  function applyCustom() {
    if (!customText.trim()) return;
    const v = clampMinutes(Number(customText));
    setMinutes(v);
    setCustomText("");
    localStorage.setItem(LS_MINUTES, String(v));
  }

  const totalSec = (active?.plannedMin ?? minutes) * 60;
  const remainSec = active
    ? Math.max(0, (Date.parse(active.endsAt) - (now + skewMs)) / 1000)
    : totalSec;
  const progress = active ? Math.min(1, 1 - remainSec / Math.max(1, totalSec)) : 0;

  // 番茄进行中时标题栏按秒倒计时，切到别的标签页也能看见剩余时间
  useDocumentTitle(
    active
      ? t("pomo.taskTitle", { clock: fmtClock(remainSec) })
      : t("pomo.plainTitle"),
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-paper text-ink">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-panel px-4 py-3">
        <span className="text-[22.5px] font-semibold tracking-tight">{t("pomo.title")}</span>
        <span className="text-[15px] tracking-[0.18em] text-faint">FOCUS</span>
        {msg && (
          <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[16.5px] text-accent">
            {msg}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {/* 系统菜单：与看板顶栏的齿轮菜单同一套样式 */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title={t("pomo.systemMenu")}
              aria-label={t("pomo.systemMenu")}
              aria-expanded={menuOpen}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                menuOpen
                  ? "border-accent/50 bg-accent-soft text-accent"
                  : "border-line text-ink-soft hover:border-accent/40 hover:text-accent"
              }`}
            >
              <svg
                width={20}
                height={20}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d={GEAR_PATH} />
              </svg>
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-[38px] z-20 w-[184px] rounded-xl border border-line bg-panel p-1.5 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.3)]">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setReasonsOpen(true);
                  }}
                  className="block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] text-ink-soft hover:bg-paper"
                >
                  {t("pomo.reasonsLink")}
                </button>
              </div>
            )}
          </div>
          <Link
            href="/"
            className="rounded-lg border border-line px-3 py-1.5 text-[16.5px] text-ink-soft transition hover:border-accent/40 hover:text-accent"
          >
            {t("pomo.backToLedger")}
          </Link>
        </div>
      </header>

      <main className="thin-scroll min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto flex max-w-[1100px] flex-col gap-4 lg:flex-row lg:items-start">
          {/* 计时区 */}
          <section className="w-full rounded-2xl border border-line bg-panel p-4 lg:w-[420px] lg:shrink-0">
            {/* 所属人：放在时钟上方 */}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 text-[16.5px] text-muted">{t("pomo.ownerLabel")}</span>
                <select
                  aria-label={t("pomo.ownerFilter")}
                  value={ownerFilter ?? ""}
                  onChange={(e) => setOwnerFilter(e.target.value || null)}
                  className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-[16.5px] text-ink outline-none focus:border-accent/50"
                >
                  <option value="">{t("bar.allPeople")}</option>
                  {owners.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center justify-center py-2">
              <div
                style={{
                  background: `conic-gradient(#2f6b57 ${progress * 100}%, #efebe3 0)`,
                  width: 240,
                  height: 240,
                  borderRadius: "50%",
                }}
                className="flex items-center justify-center"
              >
                <div className="flex h-[212px] w-[212px] flex-col items-center justify-center rounded-full bg-panel">
                  <span className="num text-[44px] font-medium leading-none tracking-tight">
                    {fmtClock(remainSec)}
                  </span>
                  <span className="mt-2 text-[16.5px] text-muted">
                    {active ? t(POMO_STATUS_KEY.running) : t("common.minutes", { n: minutes })}
                  </span>
                </div>
              </div>
            </div>

            {active ? (
              <div className="mt-1">
                <div className="text-center text-[16.5px] text-muted">
                  {hhmm(active.startedAt)} – {hhmm(active.endsAt)}
                  {active.label && <span className="text-ink-soft"> · {active.label}</span>}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSheet(true)}
                    className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[17px] font-medium text-danger transition hover:bg-danger hover:text-white"
                  >
                    {t("pomo.interrupt")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(t("pomo.cancelConfirm"))) return;
                      void finish("cancelled");
                    }}
                    className="rounded-lg border border-line px-3 py-2 text-[17px] text-ink-soft transition hover:border-accent/40"
                  >
                    {t("pomo.giveUp")}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESET_MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMinutes(m);
                        localStorage.setItem(LS_MINUTES, String(m));
                      }}
                      className={`num rounded-full border px-3 py-1 text-[17px] transition ${
                        minutes === m
                          ? "border-accent/60 bg-accent-soft font-medium text-accent"
                          : "border-line text-ink-soft hover:border-accent/40 hover:text-accent"
                      }`}
                    >
                      {t("common.minutesShort", { n: m })}
                    </button>
                  ))}
                  <div className="flex items-center gap-1">
                    <input
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value.replace(/[^\d]/g, ""))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") applyCustom();
                      }}
                      onBlur={applyCustom}
                      placeholder={t("pomo.custom")}
                      inputMode="numeric"
                      aria-label={t("pomo.customAria", { min: MIN_MINUTES, max: MAX_MINUTES })}
                      className="num w-[84px] rounded-full border border-line bg-panel px-3 py-1 text-center text-[17px] outline-none placeholder:text-faint focus:border-accent/50"
                    />
                    <span className="text-[15px] text-faint">{t("pomo.minUnit")}</span>
                  </div>
                </div>

                <label className="mt-3 block">
                  <span className="mb-1 block text-[16.5px] text-muted">{t("pomo.labelLabel")}</span>
                  <input
                    value={label}
                    onChange={(e) => setLabel(e.target.value.slice(0, 100))}
                    placeholder={t("pomo.labelPlaceholder")}
                    className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-[18px] outline-none placeholder:text-faint focus:border-accent/50"
                  />
                </label>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void start()}
                  className="mt-3 w-full rounded-xl bg-accent px-4 py-2.5 text-[19.5px] font-medium text-white transition hover:bg-accent/90 disabled:opacity-60"
                >
                  {t("pomo.startMinutes", { n: minutes })}
                </button>
              </div>
            )}
          </section>

          {/* 统计 + 记录 */}
          <section className="min-w-0 flex-1">
            <div className="rounded-2xl border border-line bg-panel p-4">
              <div className="flex items-center justify-between">
                <span className="text-[16.5px] font-medium tracking-[0.08em] text-accent">
                  {t("pomo.stats")}
                </span>
                <div className="flex gap-1">
                  {(Object.keys(RANGE_KEY) as RangeKey[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setRange(k)}
                      className={`rounded-full border px-2.5 py-0.5 text-[16px] transition ${
                        range === k
                          ? "border-accent/50 bg-accent-soft text-accent"
                          : "border-line text-muted hover:border-accent/40"
                      }`}
                    >
                      {t(RANGE_KEY[k])}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat
                  label={t("pomo.statCompleted")}
                  value={String(stats?.completed ?? 0)}
                  unit={t("pomo.unitCount")}
                />
                <Stat
                  label={t("pomo.statFocusShort")}
                  value={String(stats?.focusMin ?? 0)}
                  unit={t("pomo.unitMinute")}
                />
                <Stat
                  label={t("pomo.statInterrupted")}
                  value={String(stats?.interrupted ?? 0)}
                  unit={t("pomo.unitTimes")}
                  tone="danger"
                />
                <Stat
                  label={t("pomo.statInterruptRate")}
                  value={stats ? `${Math.round(stats.interruptRate * 100)}` : "0"}
                  unit="%"
                />
              </div>

              {stats && stats.topReasons.length > 0 && (
                <div className="mt-3 border-t border-softline pt-3">
                  <span className="text-[16px] text-muted">{t("pomo.reasons")}</span>
                  <div className="mt-2 space-y-1.5">
                    {stats.topReasons.map((r) => {
                      const max = stats.topReasons[0]?.count || 1;
                      return (
                        <div key={r.reason} className="flex items-center gap-2">
                          <span className="w-[92px] shrink-0 truncate text-[16.5px] text-ink-soft">
                            {translateReason(locale, r.reason)}
                          </span>
                          <div className="h-2 flex-1 rounded-full bg-softline">
                            <div
                              className="h-2 rounded-full bg-danger/70"
                              style={{ width: `${Math.round((r.count / max) * 100)}%` }}
                            />
                          </div>
                          <span className="num w-6 text-right text-[16px] text-muted">{r.count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 rounded-2xl border border-line bg-panel p-4">
              <div className="flex items-center justify-between">
                <span className="text-[16.5px] font-medium tracking-[0.08em] text-ink-soft">
                  {t("pomo.history")}
                </span>
                <span className="num text-[15px] text-faint">
                  {t("pomo.historyCount", { n: records.length })}
                </span>
              </div>

              {records.length === 0 ? (
                <p className="mt-4 text-center text-[16.5px] text-faint">
                  {t("pomo.emptyHistory")}
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-softline">
                  {records.map((r) => (
                    <RecordRow key={r.id} record={r} showOwner={!ownerFilter} />
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </main>

      <InterruptSheet
        open={sheet}
        reasons={reasons}
        onCancel={() => setSheet(false)}
        onConfirm={(reason, note) => {
          setSheet(false);
          void finish("interrupted", reason, note);
        }}
      />

      <InterruptReasonManager
        open={reasonsOpen}
        reasons={reasons}
        onChange={(next) => void saveReasons(next)}
        onReset={() => void saveReasons(DEFAULT_INTERRUPT_REASONS)}
        onClose={() => setReasonsOpen(false)}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  tone = "default",
}: {
  label: string;
  value: string;
  unit: string;
  tone?: "default" | "danger";
}) {
  return (
    <div className="rounded-xl border border-softline bg-paper/50 px-3 py-2">
      <div className="text-[15px] text-muted">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span
          className={`num text-[22px] font-medium ${
            tone === "danger" ? "text-danger" : "text-ink"
          }`}
        >
          {value}
        </span>
        <span className="text-[15px] text-faint">{unit}</span>
      </div>
    </div>
  );
}

function RecordRow({ record, showOwner }: { record: Pomodoro; showOwner: boolean }) {
  const { locale, t } = useI18n();
  const reasons = splitReasons(record.reason);
  const badge =
    record.status === "completed"
      ? "bg-accent-soft text-accent"
      : record.status === "interrupted"
        ? "bg-danger-soft text-danger"
        : "bg-paper text-muted";

  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="num shrink-0 text-[16.5px] text-ink-soft">
          {hhmm(record.startedAt)}–{hhmm(record.endedAt ?? record.endsAt)}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[15px] ${badge}`}>
          {t(POMO_STATUS_KEY[record.status])}
        </span>
        <span className="num text-[15px] text-muted">
          {record.status === "cancelled"
            ? t("pomo.rowCancelled", { n: record.plannedMin })
            : record.status === "running"
              ? t("pomo.rowRunning", { n: record.plannedMin })
              : t("pomo.rowDone", {
                  focus: fmtClock(record.focusSec),
                  n: record.plannedMin,
                })}
        </span>
        {showOwner && record.owner && (
          <span className="rounded-full border border-line px-2 py-0.5 text-[15px] text-ink-soft">
            {record.owner}
          </span>
        )}
        <span className="ml-auto text-[15px] text-faint">{dateLabel(record.startedAt, locale)}</span>
      </div>

      {record.label && (
        <p className="mt-1 truncate text-[16.5px] text-ink-soft">{record.label}</p>
      )}

      {(reasons.length > 0 || record.reasonNote) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {reasons.map((r) => (
            <span
              key={r}
              className="rounded-md bg-danger-soft px-1.5 py-0.5 text-[15px] text-danger"
            >
              {translateReason(locale, r)}
            </span>
          ))}
          {record.reasonNote && (
            <span className="text-[15.5px] text-muted">{record.reasonNote}</span>
          )}
        </div>
      )}
    </li>
  );
}