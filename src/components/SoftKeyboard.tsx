"use client";

import { useEffect, useMemo, useState } from "react";
import { pinyinCandidates } from "./pinyinDict";
import { useI18n } from "./I18nProvider";

/** 直接把文字写进受控 input，并让 React 收到 input 事件 */
function insertInto(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (!setter) return;

  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  const next = el.value.slice(0, start) + text + el.value.slice(end);
  setter.call(el, next);
  const caret = start + text.length;
  el.setSelectionRange(caret, caret);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function backspaceIn(el: HTMLInputElement | HTMLTextAreaElement) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (!setter) return;

  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  if (start === end && start === 0) return;
  const from = start === end ? start - 1 : start;
  const next = el.value.slice(0, from) + el.value.slice(end);
  setter.call(el, next);
  el.setSelectionRange(from, from);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const LETTER_ROWS = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["z", "x", "c", "v", "b", "n", "m"],
];

const DIGIT_ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["，", "。", "：", "、", "（", "）", "－", "／", "？", "："],
];

/** 两块面板：字母 / 数字标点；中文靠拼音候选选字选词，不单设汉字面板 */
type Panel = "letter" | "digit";

/** 常用短语：拼音打不出来时的一键兜底 */
const PHRASES = ["数学复习", "语文课堂本", "成语听写", "英语听读", "深度工作", "站会", "复盘", "午饭", "跑步", "休息"];

function isEditable(el: EventTarget | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (!(el instanceof HTMLInputElement)) return false;
  if (el.readOnly) return false;
  return !["date", "time", "file", "checkbox", "radio"].includes(el.type);
}

export function SoftKeyboard({ enabled }: { enabled: boolean }) {
  const { t } = useI18n();
  const [target, setTarget] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [hidden, setHidden] = useState(false);
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const [panel, setPanel] = useState<Panel>("letter");
  const [buf, setBuf] = useState("");

  useEffect(() => {
    if (!enabled) return;
    const onFocusIn = (e: FocusEvent) => {
      if (isEditable(e.target)) {
        setTarget(e.target);
        setHidden(false);
      }
    };
    // 焦点离开输入框（例如抽屉被收起、点了任务条）时自动收键盘
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isEditable(document.activeElement)) setHidden(true);
      }, 0);
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, [enabled]);

  const candidates = useMemo(() => pinyinCandidates(buf), [buf]);

  if (!enabled || !target || hidden || !target.isConnected) return null;

  const isZh = lang === "zh";

  function commit(text: string) {
    if (!target) return;
    insertInto(target, text);
    setBuf("");
  }

  function onLetter(ch: string) {
    if (!isZh) {
      commit(ch);
      return;
    }
    setBuf((b) => (b + ch).slice(0, 24));
  }

  function onBackspace() {
    if (isZh && buf) {
      setBuf((b) => b.slice(0, -1));
      return;
    }
    if (target) backspaceIn(target);
  }

  function onEnter() {
    setBuf("");
    target?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  }

  // 收起时把焦点也让出去，否则再点同一个输入框不会再触发 focusin
  function hide() {
    setBuf("");
    setPanel("letter");
    setHidden(true);
    target?.blur();
  }

  const key = (label: string, onClick: () => void, cls = "") => (
    <button
      type="button"
      key={`${label}-${cls}`}
      onPointerDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`num flex h-10 min-w-[30px] flex-1 items-center justify-center rounded-md border border-line bg-paper text-[16px] text-ink-soft transition active:bg-accent-soft ${cls}`}
    >
      {label}
    </button>
  );

  // 三块面板：字母 / 数字标点 / 常用汉字
  const rows: string[][] =
    panel === "digit" ? DIGIT_ROWS : LETTER_ROWS;

  const nextPanel: Panel = panel === "letter" ? "digit" : "letter";
  const panelLabel = panel === "letter" ? t("kb.digits") : t("kb.letters");

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel/95 px-2 pb-2 pt-1.5 shadow-[0_-12px_28px_-18px_rgba(0,0,0,0.35)] backdrop-blur">
      {/* 模式 + 拼音候选 / 常用短语：候选区横向滚动，收起按钮固定在右侧 */}
      <div className="mb-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            setLang(isZh ? "en" : "zh");
            setBuf("");
          }}
          className={`shrink-0 rounded-full border px-2 py-[3px] text-[15px] transition ${
            isZh ? "border-accent/50 bg-accent-soft text-accent" : "border-line text-muted"
          }`}
        >
          {isZh ? "中 / 英" : "英 / 中"}
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {isZh && buf ? (
            <>
              <span className="num shrink-0 rounded-full bg-paper px-2 py-[3px] text-[15px] text-ink-soft">
                {buf}
              </span>
              {candidates.length > 0 ? (
                candidates.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => commit(w)}
                    className="shrink-0 rounded-full border border-line px-2 py-[3px] text-[15px] text-ink transition active:bg-accent-soft"
                  >
                    {w}
                  </button>
                ))
              ) : (
                <span className="shrink-0 px-1 text-[15px] text-faint">
                  {t("kb.noMatch")}
                </span>
              )}
            </>
          ) : (
            PHRASES.map((p) => (
              <button
                key={p}
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => commit(p)}
                className="shrink-0 rounded-full border border-line px-2 py-[3px] text-[15px] text-ink-soft transition active:bg-accent-soft"
              >
                {p}
              </button>
            ))
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={hide}
          className="shrink-0 rounded-full border border-line px-2 py-[3px] text-[15px] text-muted"
        >
          {t("kb.hide")}
        </button>
      </div>

      <div className="flex flex-col gap-1">
        {rows.map((row, i) => (
          <div key={`${panel}-${i}`} className="flex gap-1">
            {row.map((ch) => (
              <button
                key={`${ch}-${i}`}
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => (panel === "letter" ? onLetter(ch) : commit(ch))}
                className="num flex h-10 min-w-[30px] flex-1 items-center justify-center rounded-md border border-line bg-paper text-[16px] text-ink-soft transition active:bg-accent-soft"
              >
                {ch}
              </button>
            ))}
          </div>
        ))}

        <div className="flex gap-1">
          {key(panelLabel, () => {
            setPanel(nextPanel);
            setBuf("");
          }, "max-w-[72px]")}
          {key(t("kb.space"), () => commit(" "), "max-w-[110px]")}
          {key("⌫", onBackspace, "max-w-[58px]")}
          {key("↵", onEnter, "max-w-[58px]")}
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={onEnter}
            className="flex h-10 flex-1 items-center justify-center rounded-md border border-accent/40 bg-accent-soft text-[16px] text-accent"
          >
            {t("kb.done")}
          </button>
        </div>
      </div>
    </div>
  );
}
