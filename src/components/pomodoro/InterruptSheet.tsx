"use client";

import { useState } from "react";
import { INTERRUPT_REASONS } from "@/lib/pomodoro";

interface Props {
  open: boolean;
  onCancel: () => void;
  onConfirm: (reason: string, note: string) => void;
}

/** 打断原因面板：多选预设 + 一句话备注 */
export function InterruptSheet({ open, onCancel, onConfirm }: Props) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");

  if (!open) return null;

  function toggle(name: string) {
    setPicked((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="关闭打断原因"
        onClick={onCancel}
        className="fixed inset-0 z-40 cursor-default bg-ink/25"
      />
      <div
        style={{ transform: "translate(-50%, -50%)" }}
        className="fixed left-1/2 top-1/2 z-50 w-[min(440px,92vw)] rounded-2xl border border-line bg-panel p-4 shadow-[0_24px_60px_-20px_rgba(24,24,24,0.4)]"
      >
        <h2 className="text-[20px] font-medium text-ink">这个番茄为什么被打断</h2>
        <p className="mt-1 text-[16.5px] text-muted">
          记录原因后，当前番茄立即结束，已专注的时长会保留。
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {INTERRUPT_REASONS.map((name) => {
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
                {name}
              </button>
            );
          })}
        </div>

        <label className="mt-3 block">
          <span className="mb-1 block text-[16.5px] text-muted">备注（选填）</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 200))}
            placeholder="例如：临时被叫去开会 20 分钟"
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
            继续番茄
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
            结束并记录
          </button>
        </div>
      </div>
    </>
  );
}