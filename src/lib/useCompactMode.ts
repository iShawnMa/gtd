"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "gtd:viewport-mode";
const SCREEN_KEY = "gtd:viewport-screen";

/** auto＝跟随屏幕，compact＝强制看板，wide＝强制桌面 */
export type ViewportMode = "auto" | "compact" | "wide";

/** 1024×600 这类小屏：宽度不够或高度不够就默认进看板模式 */
function detectSmallScreen(): boolean {
  const smallWindow = window.innerWidth < 1100 || window.innerHeight < 720;
  const smallScreen = window.screen.width <= 1100 && window.screen.height <= 700;
  return smallWindow || smallScreen;
}

function screenSig(): string {
  return `${window.screen.width}x${window.screen.height}`;
}

function readMode(): ViewportMode {
  if (typeof window === "undefined") return "auto";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    // 换了屏幕（比如桌面端手动选了宽屏模式，再到 1024×600 的小屏设备上打开）就回到自动判断
    const savedScreen = window.localStorage.getItem(SCREEN_KEY);
    if (savedScreen !== screenSig()) return "auto";
    return saved === "compact" || saved === "wide" ? saved : "auto";
  } catch {
    return "auto";
  }
}

export function useCompactMode() {
  const [mode, setMode] = useState<ViewportMode>(readMode);
  const [autoCompact, setAutoCompact] = useState<boolean>(
    () => typeof window !== "undefined" && detectSmallScreen(),
  );

  useEffect(() => {
    const measure = () => setAutoCompact(detectSmallScreen());
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
      window.localStorage.setItem(SCREEN_KEY, screenSig());
    } catch {
      // 隐私模式：忽略
    }
  }, [mode]);

  const compact = mode === "auto" ? autoCompact : mode === "compact";

  /**
   * 切换必须"点了就变"：某个状态渲染出来的效果和当前一样（比如大屏下 auto
   * 本来就是桌面视图），直接跳过，避免第一下点了没反应、要点第二下才切过去。
   */
  function cycle() {
    const modes: ViewportMode[] = ["auto", "compact", "wide"];
    const rendered = (m: ViewportMode) => (m === "auto" ? autoCompact : m === "compact");
    const current = compact;
    setMode((m) => {
      const from = modes.indexOf(m);
      for (let step = 1; step <= modes.length; step += 1) {
        const next = modes[(from + step) % modes.length];
        if (rendered(next) !== current) return next;
      }
      return m;
    });
  }

  /** 返回 i18n key，由调用方翻译 */
  const modeLabelKey =
    mode === "auto"
      ? autoCompact
        ? "mode.autoCompact"
        : "mode.autoWide"
      : mode === "compact"
        ? "mode.compact"
        : "mode.wide";

  return { compact, mode, modeLabelKey, cycle };
}
