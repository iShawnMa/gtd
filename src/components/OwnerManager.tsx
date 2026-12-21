"use client";

import { useState } from "react";
import { useStore } from "@/store/store";

interface Props {
  open: boolean;
  onClose: () => void;
}

/** 人员管理：新建、改名、删除（删人员只清掉任务上的指派，不删任务） */
export function OwnerManager({ open, onClose }: Props) {
  const { state, dispatch } = useStore();
  const [newName, setNewName] = useState("");
  const [confirmName, setConfirmName] = useState<string | null>(null);

  if (!open) return null;

  // 名单 + 任务里出现过的姓名，避免旧数据的人员没有入口
  const names: string[] = [...state.owners];
  for (const t of state.tasks) {
    if (t.owner && !names.includes(t.owner)) names.push(t.owner);
  }

  const countOf = (name: string) => state.tasks.filter((t) => t.owner === name).length;

  function add() {
    const name = newName.trim();
    if (!name || names.includes(name)) return;
    dispatch({ type: "addOwner", name });
    setNewName("");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/30 px-3 py-6">
      <div className="mt-6 w-[min(520px,94vw)] rounded-2xl border border-line bg-panel shadow-[0_24px_60px_-24px_rgba(0,0,0,0.4)]">
        <div className="flex items-center justify-between border-b border-softline px-4 py-3">
          <div>
            <h2 className="text-[20px] font-semibold text-ink">人员管理</h2>
            <p className="mt-0.5 text-[15px] text-faint">
              人员用于给任务标注所属人，顶栏可切换查看，共 {names.length} 人
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭人员管理"
            className="rounded-md px-2 py-1 text-[24px] leading-none text-muted transition hover:bg-paper hover:text-ink"
          >
            ×
          </button>
        </div>

        <div className="thin-scroll max-h-[60vh] space-y-1.5 overflow-y-auto px-3 py-3">
          {names.length === 0 && (
            <p className="px-1 py-2 text-[16.5px] text-faint">还没有人员，先在下面新建一个。</p>
          )}
          {names.map((name) => {
            const count = countOf(name);
            return (
              <div
                key={name}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/60 px-2.5 py-2"
              >
                <span
                  aria-hidden="true"
                  className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-[15px] text-accent"
                >
                  {name.slice(0, 1)}
                </span>
                <input
                  defaultValue={name}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (!next) {
                      e.target.value = name;
                      return;
                    }
                    if (next !== name && !names.includes(next)) {
                      dispatch({ type: "updateOwner", from: name, to: next });
                    } else if (next !== name) {
                      e.target.value = name;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  aria-label="人员姓名"
                  className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-[18px] text-ink outline-none focus:border-accent/50"
                />
                <span className="num shrink-0 rounded-full bg-accent-soft px-2 py-[2px] text-[15px] text-accent">
                  {count} 条
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmName === name) {
                      dispatch({ type: "deleteOwner", name });
                      setConfirmName(null);
                      return;
                    }
                    setConfirmName(name);
                  }}
                  className={`shrink-0 rounded-md px-2 py-1 text-[15px] transition ${
                    confirmName === name
                      ? "bg-danger text-white"
                      : "text-danger hover:bg-danger-soft"
                  }`}
                >
                  {confirmName === name ? "确认删除" : "删除"}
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
              placeholder="新人员姓名，回车添加"
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[18px] text-ink outline-none placeholder:text-faint focus:border-accent/50"
            />
            <button
              type="button"
              onClick={add}
              className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[16.5px] font-medium text-white transition hover:bg-accent/90"
            >
              新建人员
            </button>
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-faint">
            删除人员不会删任务，任务会退回「未指派」。
          </p>
        </div>
      </div>
    </div>
  );
}
