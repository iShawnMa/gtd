"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/store/store";
import { LIST_COLORS, withAlpha } from "@/lib/color";
import { useI18n } from "./I18nProvider";

interface Props {
  open: boolean;
  onClose: () => void;
}

/** 颜色选择：默认只显示当前配色，点一下弹出可选色板，选完即收起 */
function ColorPicker({
  value,
  onPick,
  label,
}: {
  value: string;
  onPick: (c: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const { t } = useI18n();

  const W = 168;
  const H = 112;

  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.min(Math.max(r.left, 8), window.innerWidth - W - 8);
    const below = r.bottom + 6;
    const top = below + H > window.innerHeight - 8 ? Math.max(8, r.top - H - 6) : below;
    setPos({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    place();
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <div className="shrink-0">
      <button
        ref={btnRef}
        type="button"
        aria-label={t("lists.colorOf", { label })}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-line transition hover:brightness-[1.03]"
        style={{ background: value }}
      >
        <span className="text-[13px] leading-none text-white/85">▾</span>
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label={t("lists.closeColor")}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default bg-transparent"
          />
          <div
            role="dialog"
            aria-label={t("lists.colorsOf", { label })}
            className="fixed z-40 w-[168px] rounded-xl border border-line bg-panel p-2 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.35)]"
            style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
          >
            <div className="grid grid-cols-3 gap-2">
              {LIST_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={t("lists.pickColor", { color: c })}
                  onClick={() => {
                    onPick(c);
                    setOpen(false);
                  }}
                  className="flex h-[40px] items-center justify-center rounded-lg transition hover:brightness-[0.97]"
                  style={{
                    background: withAlpha(c, 0.14),
                    border: value === c ? `2px solid ${c}` : "1px solid transparent",
                  }}
                >
                  <span
                    className="flex h-[20px] w-[20px] items-center justify-center rounded-full"
                    style={{ background: c }}
                  >
                    {value === c && <span className="text-[11px] leading-none text-white">✓</span>}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** 清单管理：新建、改名、换色、删除（删清单不删任务，只清掉归属） */
export function ListManager({ open, onClose }: Props) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(LIST_COLORS[0]);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (!open) return null;

  const lists = state.lists;
  const countOf = (id: string) => state.tasks.filter((t) => t.listId === id).length;

  function add() {
    const name = newName.trim();
    if (!name) return;
    dispatch({ type: "addList", name, color: newColor });
    setNewName("");
    const next = LIST_COLORS.find((c) => c !== newColor);
    if (next) setNewColor(next);
  }


  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/30 px-3 py-6">
      <div className="mt-6 w-[min(560px,94vw)] rounded-2xl border border-line bg-panel shadow-[0_24px_60px_-24px_rgba(0,0,0,0.4)]">
        <div className="flex items-center justify-between border-b border-softline px-4 py-3">
          <div>
            <h2 className="text-[20px] font-semibold text-ink">{t("lists.title")}</h2>
            <p className="mt-0.5 text-[15px] text-faint">
              {t("lists.subtitle", { n: lists.length })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("lists.close")}
            className="rounded-md px-2 py-1 text-[24px] leading-none text-muted transition hover:bg-paper hover:text-ink"
          >
            ×
          </button>
        </div>

        <div className="thin-scroll max-h-[60vh] space-y-1.5 overflow-y-auto px-3 py-3">
          {lists.length === 0 && (
            <p className="px-1 py-2 text-[16.5px] text-faint">{t("lists.emptyNew")}</p>
          )}
          {lists.map((l) => {
            const count = countOf(l.id);
            return (
              <div
                key={l.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/60 px-2.5 py-2"
              >
                <input
                  value={l.name}
                  onChange={(e) =>
                    dispatch({ type: "updateList", id: l.id, patch: { name: e.target.value } })
                  }
                  aria-label={t("lists.name")}
                  className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-[18px] text-ink outline-none focus:border-accent/50"
                />
                <ColorPicker
                  label={l.name || t("lists.fallbackName")}
                  value={l.color}
                  onPick={(c) => dispatch({ type: "updateList", id: l.id, patch: { color: c } })}
                />
                <span
                  className="num shrink-0 rounded-full px-2 py-[2px] text-[15px]"
                  style={{ color: withAlpha(l.color, 1), background: withAlpha(l.color, 0.12) }}
                >
                  {t("lists.tasksCount", { n: count })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmId === l.id) {
                      dispatch({ type: "deleteList", id: l.id });
                      setConfirmId(null);
                      return;
                    }
                    setConfirmId(l.id);
                  }}
                  className={`shrink-0 rounded-md px-2 py-1 text-[15px] transition ${
                    confirmId === l.id
                      ? "bg-danger text-white"
                      : "text-danger hover:bg-danger-soft"
                  }`}
                >
                  {confirmId === l.id ? t("lists.confirmDelete") : t("lists.delete")}
                </button>
              </div>
            );
          })}
        </div>

        <div className="border-t border-softline px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <ColorPicker label={t("lists.new")} value={newColor} onPick={setNewColor} />
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
              }}
              placeholder={t("lists.namePlaceholder")}
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[18px] text-ink outline-none placeholder:text-faint focus:border-accent/50"
            />
            <button
              type="button"
              onClick={add}
              className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[16.5px] font-medium text-white transition hover:bg-accent/90"
            >
              {t("lists.new")}
            </button>
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-faint">
            {t("lists.deleteHint")}
          </p>
        </div>
      </div>
    </div>
  );
}



