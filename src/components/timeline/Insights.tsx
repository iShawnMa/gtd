"use client";

import type { TaskList } from "@/lib/types";
import type { DayLayout } from "@/lib/layout";
import type { Metrics } from "@/lib/metrics";
import { fmtDur, fmtHM } from "@/lib/time";
import { taskTitle } from "@/lib/task-title";
import { DEFAULT_LIST_COLOR, withAlpha } from "@/lib/color";

interface Props {
  layout: DayLayout;
  lists: TaskList[];
  metrics: Metrics;
}

export function Insights({ layout, lists, metrics }: Props) {
  const blocks = [...metrics.freeBlocks]
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .slice(0, 4);

  const groups = new Map<string, number>();
  for (const row of layout.rows) {
    if (!row.planned) continue;
    const key = row.task.listId ?? "__none";
    groups.set(key, (groups.get(key) ?? 0) + (row.planned.end - row.planned.start));
  }
  const rows = [...groups.entries()]
    .map(([id, minutes]) => {
      const list = lists.find((l) => l.id === id);
      return {
        id,
        name: list?.name ?? "无清单",
        color: list?.color ?? DEFAULT_LIST_COLOR,
        minutes,
      };
    })
    .sort((a, b) => b.minutes - a.minutes);
  const total = rows.reduce((acc, r) => acc + r.minutes, 0);

  const deviations = layout.rows
    .filter((r) => r.planned && r.actual)
    .map((r) => ({
      task: r.task,
      planned: r.planned!.end - r.planned!.start,
      actual: r.actual!.end - r.actual!.start,
      delta: r.actual!.end - r.actual!.start - (r.planned!.end - r.planned!.start),
    }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 4);

  return (
    <div className="thin-scroll grid min-h-0 min-w-0 flex-1 content-start gap-3 overflow-y-auto px-5 py-4 xl:grid-cols-2">
      <section className="rounded-xl border border-softline bg-paper/45 p-3.5">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-[16.5px] font-medium tracking-[0.1em] text-ink-soft">
            空闲时段
          </h3>
          <span className="num text-[15px] text-faint">
            共 {fmtDur(metrics.freeTotal)} · {metrics.freeBlocks.length} 块
          </span>
        </div>

        {blocks.length === 0 ? (
          <p className="py-3 text-[16.5px] text-faint">这一整天都被排满了，没有空闲块。</p>
        ) : (
          <ul className="space-y-2">
            {blocks.map((b) => {
              const mins = b.end - b.start;
              const ratio = metrics.freeTotal > 0 ? mins / metrics.freeTotal : 0;
              return (
                <li key={`${b.start}-${b.end}`} className="flex items-center gap-2">
                  <span className="num w-[96px] shrink-0 text-[16.5px] text-ink-soft">
                    {fmtHM(b.start)}–{fmtHM(b.end)}
                  </span>
                  <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-softline">
                    <div
                      className="h-full rounded-full bg-accent/45"
                      style={{ width: `${Math.max(4, ratio * 100)}%` }}
                    />
                  </div>
                  <span className="num w-12 shrink-0 text-right text-[15px] text-faint">
                    {fmtDur(mins)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-softline bg-paper/45 p-3.5">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-[16.5px] font-medium tracking-[0.1em] text-ink-soft">
            按清单的时间分配
          </h3>
          <span className="num text-[15px] text-faint">合计 {fmtDur(total)}</span>
        </div>

        {total === 0 ? (
          <p className="py-3 text-[16.5px] text-faint">还没有安排任何区间任务。</p>
        ) : (
          <>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-softline">
              {rows.map((r) => (
                <div
                  key={r.id}
                  className="h-full"
                  style={{
                    width: `${(r.minutes / total) * 100}%`,
                    background: withAlpha(r.color, 0.85),
                  }}
                />
              ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center gap-1.5 text-[16.5px]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: r.color }}
                  />
                  <span className="truncate text-ink-soft">{r.name}</span>
                  <span className="num ml-auto shrink-0 text-faint">
                    {fmtDur(r.minutes)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="rounded-xl border border-softline bg-paper/45 p-3.5 md:col-span-2">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-[16.5px] font-medium tracking-[0.1em] text-ink-soft">
            执行偏差（实际 − 计划）
          </h3>
          <span className="num text-[15px] text-faint">
            {deviations.length > 0 ? `${deviations.length} 项有实际记录` : "尚无实际记录"}
          </span>
        </div>

        {deviations.length === 0 ? (
          <p className="py-2 text-[16.5px] text-faint">
            给任务填写「实际开始 / 实际结束」，这里会显示计划与实际的差距。
          </p>
        ) : (
          <ul className="space-y-1.5">
            {deviations.map((d) => (
              <li key={d.task.id} className="flex items-center gap-2.5 text-[16.5px]">
                <span className="truncate text-ink-soft">{taskTitle(d.task.title)}</span>
                <span className="num ml-auto shrink-0 text-faint">
                  计划 {fmtDur(d.planned)}
                </span>
                <span className="num shrink-0 text-ink-soft">实际 {fmtDur(d.actual)}</span>
                <span
                  className={`num w-16 shrink-0 rounded-full px-1.5 py-0.5 text-center text-[15px] ${
                    d.delta === 0
                      ? "bg-softline text-muted"
                      : d.delta > 0
                        ? "bg-danger-soft text-danger"
                        : "bg-accent-soft text-accent"
                  }`}
                >
                  {d.delta === 0 ? "持平" : `${d.delta > 0 ? "+" : "−"}${fmtDur(Math.abs(d.delta))}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}



