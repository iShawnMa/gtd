"use client";

import type { Metrics } from "@/lib/metrics";
import { fmtDur, fmtHM } from "@/lib/time";

interface Props {
  metrics: Metrics;
  rangeLabel: string;
  zoomed: boolean;
}

function Stat({
  label,
  value,
  hint,
  tone = "ink",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "ink" | "accent" | "danger" | "muted";
}) {
  const toneClass =
    tone === "accent"
      ? "text-accent"
      : tone === "danger"
        ? "text-danger"
        : tone === "muted"
          ? "text-muted"
          : "text-ink";
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="whitespace-nowrap text-[15px] tracking-wide text-faint">{label}</span>
      <span className={`num whitespace-nowrap text-[19.5px] font-medium ${toneClass}`}>{value}</span>
      {hint && <span className="num whitespace-nowrap text-[15px] text-faint">{hint}</span>}
    </div>
  );
}

export function MetricsBar({ metrics, rangeLabel, zoomed }: Props) {
  const coveragePct = Math.round(metrics.coverage * 100);
  const plannedPct = Math.round(metrics.plannedCoverage * 100);
  const delta = metrics.delta;
  const deltaLabel =
    delta === 0
      ? "与计划一致"
      : `${delta > 0 ? "超" : "少"} ${fmtDur(Math.abs(delta))}`;

  return (
    <div className="shrink-0 overflow-x-auto border-t border-line bg-panel px-5 py-3">
      <div className="flex w-max min-w-full items-start gap-x-5">
        <div className="flex min-w-[210px] flex-col justify-center gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="whitespace-nowrap text-[15px] tracking-wide text-faint">
              时间利用率
            </span>
            <span className="num text-[16.5px] text-muted">{coveragePct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-softline">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500"
              style={{ width: `${Math.min(100, coveragePct)}%` }}
            />
          </div>
          <span className="num whitespace-nowrap text-[15px] text-faint">
            实际 / {rangeLabel} · 计划排班 {plannedPct}%
          </span>
        </div>

        <div className="h-full w-px self-stretch bg-softline" />

        <Stat label="计划占用" value={fmtDur(metrics.plannedMin)} />
        <Stat
          label="实际占用"
          value={fmtDur(metrics.actualMin)}
          hint={deltaLabel}
          tone={Math.abs(delta) > 0 ? "muted" : "ink"}
        />
        <Stat
          label="时间冲突"
          value={metrics.conflictMin > 0 ? fmtDur(metrics.conflictMin) : "无"}
          hint={metrics.conflictMin > 0 ? `${metrics.conflictTasks} 个任务重叠` : undefined}
          tone={metrics.conflictMin > 0 ? "danger" : "muted"}
        />
        <Stat
          label="空闲"
          value={`${metrics.freeBlocks.length} 块`}
          hint={
            metrics.longestFree
              ? `最长 ${fmtDur(metrics.longestFree.end - metrics.longestFree.start)}（${fmtHM(
                  metrics.longestFree.start,
                )}起）`
              : "无"
          }
          tone="muted"
        />
        <Stat
          label="结构"
          value={`${metrics.intervalCount} 区间`}
          hint={`${metrics.pointCount} 时刻 · 完成 ${metrics.doneCount}/${metrics.totalCount}`}
          tone="muted"
        />

        {!zoomed && (
          <div className="ml-auto hidden items-center gap-2 self-center pl-6 2xl:flex">
            <span className="text-[15px] leading-tight text-faint">
              在时间轴上按住拖拽
              <br />
              可放大所选时段
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

