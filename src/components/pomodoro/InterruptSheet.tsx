"use client";

import { useState } from "react";
import { DEFAULT_INTERRUPT_REASONS } from "@/lib/pomodoro";
import { translateReason } from "@/lib/i18n";
import { useI18n } from "../I18nProvider";

interface Props {
  open: boolean;
  /** 可选原因，来自设置（界面可配置）；为空时回落到内置默认值 */
  reasons: string[];
  onCancel: () => void;
  onConfirm: (reason: string, note: string) => void;
}

/** 打断原因面板：多选预设 + 一句话备注 */
export function InterruptSheet({ open, reasons, onCancel, onConfirm }: Props) {
  const { locale, t } = useI18n();
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");

  if (!open) return null;

  const options = reasons.length > 0 ? reasons : DEFAULT_INTERRUPT_REASONS;

  function toggle(name: string) {
    setPicked((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label={t("pomo.sheet.close")}
        onClick={onCancel}
        className="fixed inset-0 z-40 cursor-default bg-ink/25"
      />
      <div
        style={{ transform: "translate(-50%, -50%)" }}
        className="fixed left-1/2 top-1/2 z-50 w-[min(440px,92vw)] rounded-2xl border border-line bg-panel p-4 shadow-[0_24px_60px_-20px_rgba(24,24,24,0.4)]"
      >
        <h2 className="text-[20px] font-medium text-ink">{t("pomo.sheet.title")}</h2>
        <p className="mt-1 text-[16.5px] text-muted">{t("pomo.sheet.hint")}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {options.map((name) => {
            const on = picked.includes(name);
            return (
              <button
                key={name}
                type="button"
                onClick={() => toggle(name)}
                aria-pressed={on}
                className={`rounded-full border px-2.5 py-1 text-[16.5px] transition ${
                  on
                    ? "border-danger/50 bg-danger-soft text-danger"
                    : "border-line text-ink-soft hover:border-accent/40 hover:text-accent"
                }`}
              >
                {translateReason(locale, name)}
              </button>
            );
          })}
        </div>

        <label className="mt-3 block">
          <span className="mb-1 block text-[16.5px] text-muted">{t("pomo.sheet.noteLabel")}</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 200))}
            placeholder={t("pomo.sheet.notePlaceholder")}
            className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-[18px] outline-none placeholder:text-faint focus:border-accent/50"
          />
        </label>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setPicked([]);
              setNote("");
              onCancel();
            }}
            className="rounded-lg border border-line px-3.5 py-1.5 text-[16.5px] text-ink-soft transition hover:border-accent/40"
          >
            {t("pomo.sheet.keepGoing")}
          </button>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => {
              onConfirm(picked.join(","), note);
              setPicked([]);
              setNote("");
            }}
            className={`rounded-lg px-3.5 py-1.5 text-[16.5px] font-medium text-white transition ${
              picked.length === 0
                ? "cursor-not-allowed bg-danger/40"
                : "bg-danger hover:bg-danger/90"
            }`}
          >
            {t("pomo.sheet.confirm")}
          </button>
        </div>
      </div>
    </>
  );
}