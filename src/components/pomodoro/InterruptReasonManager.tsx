"use client";

import { useState } from "react";
import { MAX_REASON_CHARS, MAX_REASONS } from "@/lib/pomodoro";
import { translateReason } from "@/lib/i18n";
import { useI18n } from "../I18nProvider";

interface Props {
  open: boolean;
  /** 当前原因列表（受控，由番茄钟页面持有并负责持久化） */
  reasons: string[];
  onChange: (next: string[]) => void;
  onClose: () => void;
  /** 恢复默认的回调；不传则只清空成本地默认值 */
  onReset: () => void;
}

/**
 * 打断原因管理：番茄钟被打断时点选的选项列表。
 * 只影响以后的选择——已记录的番茄钟里存的是当时的原文，不会跟着改名。
 */
export function InterruptReasonManager({ open, reasons, onChange, onClose, onReset }: Props) {
  const { locale, t } = useI18n();
  const [newName, setNewName] = useState("");
  const [confirmName, setConfirmName] = useState<string | null>(null);

  if (!open) return null;

  const full = reasons.length >= MAX_REASONS;

  function add() {
    const name = newName.trim().slice(0, MAX_REASON_CHARS);
    if (!name || reasons.includes(name) || full) return;
    onChange([...reasons, name]);
    setNewName("");
  }

  function rename(from: string, to: string) {
    const next = to.trim().slice(0, MAX_REASON_CHARS);
    if (!next || next === from || reasons.includes(next)) return;
    const list = reasons.map((n) => (n === from ? next : n));
    onChange(list.filter((n, i) => list.indexOf(n) === i));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/30 px-3 py-6">
      <div className="mt-6 w-[min(520px,94vw)] rounded-2xl border border-line bg-panel shadow-[0_24px_60px_-24px_rgba(0,0,0,0.4)]">
        <div className="flex items-center justify-between border-b border-softline px-4 py-3">
          <div>
            <h2 className="text-[20px] font-semibold text-ink">{t("reasons.title")}</h2>
            <p className="mt-0.5 text-[15px] text-faint">
              {t("reasons.subtitle", { n: reasons.length })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("reasons.close")}
            className="rounded-md px-2 py-1 text-[24px] leading-none text-muted transition hover:bg-paper hover:text-ink"
          >
            ×
          </button>
        </div>

        <div className="thin-scroll max-h-[52vh] space-y-1.5 overflow-y-auto px-3 py-3">
          {reasons.length === 0 && (
            <p className="px-1 py-2 text-[16.5px] text-faint">{t("reasons.emptyNew")}</p>
          )}
          {reasons.map((name, idx) => {
            // 内置原因在库里是固定 token，输入框显示翻译后的文案；
            // 没改动就不回写，避免把 token 覆盖成当前语言
            const label = translateReason(locale, name);
            return (
              <div
                key={`${name}-${idx}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/60 px-2.5 py-2"
              >
                <span className="num w-5 shrink-0 text-center text-[15px] text-faint">
                  {idx + 1}
                </span>
                <input
                  defaultValue={label}
                  onBlur={(e) => {
                    const next = e.target.value.trim().slice(0, MAX_REASON_CHARS);
                    if (!next || next === label) {
                      e.target.value = label;
                      return;
                    }
                    if (!reasons.includes(next)) {
                      rename(name, next);
                    } else {
                      e.target.value = label;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  aria-label={t("reasons.name")}
                  maxLength={MAX_REASON_CHARS}
                  className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-[18px] text-ink outline-none focus:border-accent/50"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (confirmName === name) {
                      onChange(reasons.filter((n) => n !== name));
                      setConfirmName(null);
                      return;
                    }
                    setConfirmName(name);
                  }}
                  onBlur={() => setConfirmName((v) => (v === name ? null : v))}
                  className={`shrink-0 rounded-md px-2 py-1 text-[15px] transition ${
                    confirmName === name
                      ? "bg-danger text-white"
                      : "text-danger hover:bg-danger-soft"
                  }`}
                >
                  {confirmName === name ? t("reasons.confirmDelete") : t("reasons.delete")}
                </button>
              </div>
            );
          })}
        </div>

        <div className="border-t border-softline px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
              }}
              placeholder={t("reasons.namePlaceholder")}
              maxLength={MAX_REASON_CHARS}
              disabled={full}
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[18px] text-ink outline-none placeholder:text-faint focus:border-accent/50 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={add}
              disabled={full}
              className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[16.5px] font-medium text-white transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:bg-accent/40"
            >
              {t("reasons.new")}
            </button>
            <button
              type="button"
              onClick={onReset}
              className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-[16.5px] text-ink-soft transition hover:border-accent/40 hover:text-accent"
            >
              {t("reasons.reset")}
            </button>
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-faint">{t("reasons.deleteHint")}</p>
        </div>
      </div>
    </div>
  );
}