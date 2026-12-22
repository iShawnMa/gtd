"use client";

import type { Metrics } from "@/lib/metrics";
import { fmtDur, fmtHM } from "@/lib/time";
import { useI18n } from "../I18nProvider";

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
  const { t } = useI18n();
  const coveragePct = Math.round(metrics.coverage * 100);
  const plannedPct = Math.round(metrics.plannedCoverage * 100);
  const delta = metrics.delta;
  const deltaLabel =
    delta === 0
      ? t("metrics.onTrack")
      : t(delta > 0 ? "metrics.overBy" : "metrics.underBy", {
          dur: fmtDur(Math.abs(delta)),
        });

  return (
    <div className="shrink-0 overflow-x-auto border-t border-line bg-panel px-5 py-3">
      <div className="flex w-max min-w-full items-start gap-x-5">
        <div className="flex min-w-[210px] flex-col justify-center gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="whitespace-nowrap text-[15px] tracking-wide text-faint">
              {t("metrics.utilization")}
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
            {t("metrics.ofViewport", { range: rangeLabel, pct: plannedPct })}
          </span>
        </div>

        <div className="h-full w-px self-stretch bg-softline" />

        <Stat label={t("metrics.plannedLabel")} value={fmtDur(metrics.plannedMin)} />
        <Stat
          label={t("metrics.actual")}
          value={fmtDur(metrics.actualMin)}
          hint={deltaLabel}
          tone={Math.abs(delta) > 0 ? "muted" : "ink"}
        />
        <Stat
          label={t("metrics.conflict")}
          value={metrics.conflictMin > 0 ? fmtDur(metrics.conflictMin) : t("metrics.conflictNone")}
          hint={
            metrics.conflictMin > 0
              ? t("metrics.conflictOf", { n: metrics.conflictTasks })
              : undefined
          }
          tone={metrics.conflictMin > 0 ? "danger" : "muted"}
        />
        <Stat
          label={t("metrics.free")}
          value={t("metrics.freeBlocks", { n: metrics.freeBlocks.length })}
          hint={
            metrics.longestFree
              ? t("metrics.longestFreeFrom", {
                  dur: fmtDur(metrics.longestFree.end - metrics.longestFree.start),
                  start: fmtHM(metrics.longestFree.start),
                })
              : t("metrics.conflictNone")
          }
          tone="muted"
        />
        <Stat
          label={t("metrics.structure")}
          value={t("metrics.intervals", { n: metrics.intervalCount })}
          hint={t("metrics.structureHint", {
            points: metrics.pointCount,
            done: metrics.doneCount,
            total: metrics.totalCount,
          })}
          tone="muted"
        />

        {!zoomed && (
          <div className="ml-auto hidden items-center gap-2 self-center pl-6 2xl:flex">
            <span className="whitespace-pre-line text-[15px] leading-tight text-faint">
              {t("metrics.dragHint")}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

