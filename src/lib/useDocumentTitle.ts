"use client";

import { useEffect } from "react";

export const DEFAULT_TITLE = "时间账本 · GTD 时间利用可视化";

/** 超过这个字符数就改成滚动显示（英文按字符算是中文的 1.8 倍左右，调用方可覆盖） */
const SCROLL_CHARS = 22;
/** 每步滚动间隔（毫秒） */
const SCROLL_INTERVAL = 420;
/** 循环时的分隔符，避免首尾文字粘连 */
const SEPARATOR = "　　·　　";

/**
 * 把文本写进浏览器标题栏。
 * 太长时逐字滚动（标题栏宽度有限，直接截断看不出是什么任务）。
 * forceScroll：即使没超长也滚动，用于「多个任务名」这种需要轮流看的场景。
 */
export function useDocumentTitle(
  text: string | null | undefined,
  opts?: { forceScroll?: boolean; fallback?: string; windowChars?: number },
) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  const forceScroll = opts?.forceScroll === true;
  const fallback = opts?.fallback ?? DEFAULT_TITLE;
  const windowChars = Math.max(8, opts?.windowChars ?? SCROLL_CHARS);

  useEffect(() => {
    if (!clean) {
      document.title = fallback;
      return;
    }

    const chars = Array.from(clean);
    if (!forceScroll && chars.length <= windowChars) {
      document.title = clean;
      return;
    }

    const loop = Array.from(`${clean}${SEPARATOR}`);
    let offset = 0;
    const tick = () => {
      let out = "";
      for (let i = 0; i < windowChars; i += 1) {
        out += loop[(offset + i) % loop.length];
      }
      document.title = out;
      offset = (offset + 1) % loop.length;
    };
    tick();
    const id = window.setInterval(tick, SCROLL_INTERVAL);

    return () => {
      window.clearInterval(id);
      document.title = fallback;
    };
  }, [clean, forceScroll, fallback, windowChars]);
}