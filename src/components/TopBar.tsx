"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "@/store/store";
import { addDaysKey, fileStamp, shortDate, todayKey, weekdayName } from "@/lib/time";
import { shortId } from "@/lib/id";
import { normalizeState } from "@/lib/storage";
import { LOCALE_SHORT } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

interface Props {
  dayKey: string;
  onDayChange: (key: string) => void;
  onNewTask: () => void;
  compact: boolean;
  modeLabelKey: string;
  onCycleMode: () => void;
  onOpenSidebar: () => void;
  statsOpen: boolean;
  onToggleStats: () => void;
  onOpenLists: () => void;
  onOpenOwners: () => void;
  onOpenReasons: () => void;
  owners: string[];
  ownerFilter: string | null;
  onOwnerChange: (name: string | null) => void;
}

/** 顶栏按钮统一用图标，标题栏文字在这里维护 */
const ICON_PATHS: Record<string, string> = {
  // 任务：清单
  tasks: "M4 6h16M4 12h16M4 18h10",
  // 统计：柱状图
  stats: "M5 19V9M12 19V5M19 19v-7M3 21h18",
  // 看板视图：左窄右宽的双栏
  compactView: "M3 4h18v16H3zM9 4v16",
  // 桌面视图：等宽双栏
  wideView: "M3 4h18v16H3zM12 4v16",
  // 全屏：外扩箭头
  expand: "M4 9V4h5M20 15v5h-5M4 15v5h5M20 9V4h-5",
  // 退出全屏：内收箭头
  collapse: "M9 4v5H4M15 20v-5h5M15 4v5h5M9 20v-5H4",
  // 系统：齿轮
  system:
    "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  plus: "M12 5v14M5 12h14",
  // 番茄钟：时钟
  timer: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2",
};

function Icon({ name, size = 20 }: { name: keyof typeof ICON_PATHS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function IconButton({
  label,
  onClick,
  icon,
  active = false,
  tone = "default",
  size = 20,
}: {
  label: string;
  onClick: () => void;
  icon: keyof typeof ICON_PATHS;
  active?: boolean;
  tone?: "default" | "accent";
  size?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
        tone === "accent"
          ? "border-accent bg-accent text-white hover:bg-accent/90"
          : active
            ? "border-accent/50 bg-accent-soft text-accent"
            : "border-line text-ink-soft hover:border-accent/40 hover:text-accent"
      }`}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function TopBar({
  dayKey,
  onDayChange,
  onNewTask,
  compact,
  modeLabelKey,
  onCycleMode,
  onOpenSidebar,
  statsOpen,
  onToggleStats,
  onOpenLists,
  owners,
  ownerFilter,
  onOwnerChange,
  onOpenOwners,
  onOpenReasons,
}: Props) {
  const { state, dispatch } = useStore();
  const { t, locale, toggleLocale } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    onChange();
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    void document.documentElement.requestFullscreen?.().catch(() => {
      setNote(t("bar.fullscreenDenied"));
    });
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 2600);
    return () => clearTimeout(timer);
  }, [note]);

  const isToday = dayKey === todayKey();

  function exportJson() {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gtd-${fileStamp()}-${shortId()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
    setNote(t("menu.exported"));
  }

  async function importJson(file: File) {
    try {
      const text = await file.text();
      const next = normalizeState(JSON.parse(text));
      if (!next) {
        setNote(t("menu.importInvalid"));
        return;
      }
      dispatch({ type: "replaceState", state: next });
      setNote(t("menu.imported", { n: next.tasks.length }));
      setMenuOpen(false);
    } catch {
      setNote(t("menu.importUnparsable"));
    }
  }

  return (
    <header
      className={`relative z-30 flex shrink-0 items-center gap-3 border-b border-line bg-panel ${
        compact ? "h-14 px-3" : "h-20 gap-4 px-4"
      }`}
    >
      <div className="flex items-baseline gap-2">
        <span
          className={`font-semibold tracking-tight ${compact ? "text-[18px]" : "text-[22.5px]"}`}
        >
          {t("app.title")}
        </span>
        {!compact && (
          <span className="hidden text-[15px] tracking-[0.18em] text-faint sm:inline">
            {t("app.subtitle")}
          </span>
        )}
      </div>

      <div className={`flex items-center gap-1.5 ${compact ? "ml-1" : "ml-4"}`}>
        <button
          type="button"
          aria-label={t("bar.prevDay")}
          onClick={() => onDayChange(addDaysKey(dayKey, -1))}
          className={`rounded-md px-1.5 py-1 leading-none text-muted transition hover:bg-paper hover:text-ink ${
            compact ? "text-[20px]" : "text-[22.5px]"
          }`}
        >
          ‹
        </button>
        <label
          className={`relative flex items-center gap-1.5 rounded-lg border border-line ${
            compact ? "px-2 py-1" : "gap-2 px-3 py-1.5"
          }`}
        >
          <span className={`num font-medium ${compact ? "text-[17px]" : "text-[19.5px]"}`}>
            {shortDate(dayKey, locale)}
          </span>
          <span className={`text-muted ${compact ? "text-[15px]" : "text-[16.5px]"}`}>
            {weekdayName(dayKey, locale)}
          </span>
          {isToday && (
            <span className="rounded-full bg-accent-soft px-1.5 text-[15px] text-accent">
              {t("common.today")}
            </span>
          )}
          <input
            type="date"
            value={dayKey}
            onChange={(e) => e.target.value && onDayChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={t("bar.pickDate")}
          />
        </label>
        <button
          type="button"
          aria-label={t("bar.nextDay")}
          onClick={() => onDayChange(addDaysKey(dayKey, 1))}
          className={`rounded-md px-1.5 py-1 leading-none text-muted transition hover:bg-paper hover:text-ink ${
            compact ? "text-[20px]" : "text-[22.5px]"
          }`}
        >
          ›
        </button>
        {!isToday && (
          <button
            type="button"
            onClick={() => onDayChange(todayKey())}
            className="ml-1 rounded-full border border-line px-2.5 py-1 text-[16.5px] text-ink-soft transition hover:border-accent/50 hover:text-accent"
          >
            {t("bar.backToToday")}
          </button>
        )}
      </div>

      {/* 所属人 / 所有人 切换 */}
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={t("bar.switchOwner", { name: ownerFilter ?? t("bar.allPeople") })}
          aria-expanded={ownerOpen}
          onClick={() => setOwnerOpen((v) => !v)}
          className={`flex items-center gap-1.5 rounded-full border px-2 py-1 transition ${
            ownerFilter
              ? "border-accent/60 bg-accent-soft text-accent"
              : "border-line text-ink-soft hover:border-accent/40 hover:text-accent"
          } ${compact ? "text-[15.5px]" : "text-[16.5px]"}`}
        >
          <svg
            width={17}
            height={17}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="8" r="3.6" />
            <path d="M4.5 20c1.6-3.6 4.2-5.2 7.5-5.2S18 16.4 19.5 20" />
          </svg>
          <span className="max-w-[96px] truncate">{ownerFilter ?? t("bar.allPeople")}</span>
        </button>

        {ownerOpen && (
          <>
            <button
              type="button"
              aria-label={t("bar.closeOwnerPicker")}
              onClick={() => setOwnerOpen(false)}
              className="fixed inset-0 z-10 cursor-default bg-transparent"
            />
            <div className="absolute left-0 top-[38px] z-20 w-[196px] rounded-xl border border-line bg-panel p-1.5 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.3)]">
              <button
                type="button"
                onClick={() => {
                  onOwnerChange(null);
                  setOwnerOpen(false);
                }}
                className={`block w-full rounded-md px-2.5 py-1.5 text-left text-[16.5px] hover:bg-paper ${
                  ownerFilter ? "text-ink-soft" : "font-medium text-accent"
                }`}
              >
                {t("bar.allPeople")}
              </button>
              {owners.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    onOwnerChange(name);
                    setOwnerOpen(false);
                  }}
                  className={`block w-full truncate rounded-md px-2.5 py-1.5 text-left text-[16.5px] hover:bg-paper ${
                    ownerFilter === name ? "font-medium text-accent" : "text-ink-soft"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {note && (
        <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[16.5px] text-accent">
          {note}
        </span>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        {compact && (
          <>
            <IconButton label={t("bar.tasks")} icon="tasks" onClick={onOpenSidebar} />
            <IconButton
              label={t("bar.stats")}
              icon="stats"
              onClick={onToggleStats}
              active={statsOpen}
            />
          </>
        )}
        <IconButton
          label={t("bar.switchMode", { mode: t(modeLabelKey) })}
          icon={compact ? "wideView" : "compactView"}
          onClick={onCycleMode}
        />
        {/* 语言切换：显示"另一种"语言的短标签，点一下即切换 */}
        <button
          type="button"
          onClick={toggleLocale}
          title={t("bar.language")}
          aria-label={t("bar.language")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-[15px] font-medium text-ink-soft transition hover:border-accent/40 hover:text-accent"
        >
          {locale === "zh" ? LOCALE_SHORT.en : LOCALE_SHORT.zh}
        </button>
        <Link
          href="/timer"
          title={t("bar.timer")}
          aria-label={t("bar.timer")}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg border border-line text-ink-soft transition hover:border-accent/40 hover:text-accent ${
            compact ? "h-9 w-9 justify-center" : "h-9 px-2.5"
          }`}
        >
          <Icon name="timer" size={20} />
          {!compact && <span className="text-[16.5px]">{t("bar.timer")}</span>}
        </Link>
        <IconButton
          label={fullscreen ? t("bar.exitFullscreen") : t("bar.fullscreen")}
          icon={fullscreen ? "collapse" : "expand"}
          onClick={toggleFullscreen}
        />
        <div className="relative" ref={menuRef}>
          <IconButton
            label={t("bar.system")}
            icon="system"
            onClick={() => setMenuOpen((v) => !v)}
            active={menuOpen}
          />
          {menuOpen && (
            <div className="absolute right-0 top-[38px] w-[184px] rounded-xl border border-line bg-panel p-1.5 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.3)]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenLists();
                }}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] text-ink-soft hover:bg-paper"
              >
                {t("menu.lists")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenOwners();
                }}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] text-ink-soft hover:bg-paper"
              >
                {t("menu.owners")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenReasons();
                }}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] text-ink-soft hover:bg-paper"
              >
                {t("menu.reasons")}
              </button>
              <div className="my-1 h-px bg-softline" />
              <button
                type="button"
                onClick={exportJson}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] text-ink-soft hover:bg-paper"
              >
                {t("menu.export")}
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] text-ink-soft hover:bg-paper"
              >
                {t("menu.import")}
              </button>
              <div className="my-1 h-px bg-softline" />
              <button
                type="button"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  dispatch({ type: "clearTasks" });
                  setConfirmClear(false);
                  setMenuOpen(false);
                  setNote(t("menu.cleared"));
                }}
                onBlur={() => setConfirmClear(false)}
                className={`block w-full rounded-md px-2.5 py-1.5 text-left text-[18px] ${
                  confirmClear
                    ? "bg-danger text-white"
                    : "text-danger hover:bg-danger-soft"
                }`}
              >
                {confirmClear ? t("menu.clearConfirm") : t("menu.clear")}
              </button>
              <p className="px-2.5 pb-1 pt-1.5 text-[15px] leading-relaxed text-faint">
                {t("menu.dataHint")}
              </p>
            </div>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importJson(file);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={onNewTask}
          title={t("bar.newTask")}
          aria-label={t("bar.newTask")}
          className={`ml-0.5 flex shrink-0 items-center justify-center rounded-lg bg-accent font-medium text-white transition hover:bg-accent/90 ${
            compact ? "h-9 w-9" : "h-10 w-10"
          }`}
        >
          <Icon name="plus" size={compact ? 20 : 22} />
        </button>
      </div>
    </header>
  );
}



