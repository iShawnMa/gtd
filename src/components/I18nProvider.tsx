"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  detectLocale,
  isLocale,
  translate,
  type Locale,
  type Vars,
} from "@/lib/i18n";

type Ctx = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: string, vars?: Vars) => string;
};

const I18nContext = createContext<Ctx | null>(null);

function readCookieLocale(): Locale | null {
  const hit = document.cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${LOCALE_COOKIE}=`));
  if (!hit) return null;
  const value = decodeURIComponent(hit.slice(LOCALE_COOKIE.length + 1));
  return isLocale(value) ? value : null;
}

/**
 * 语言解析顺序：cookie → localStorage → 浏览器语言。
 * 首次渲染先给默认值（服务端 HTML 也是它，避免 hydration 不一致），
 * 挂载后立刻校正；因为页面内容本来就要等 store 从 localStorage 读出来，用户看不到闪烁。
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    // 放到下一轮事件循环再写：避免在 effect 内同步 setState 触发级联渲染
    const id = window.setTimeout(() => {
      const stored = (() => {
        try {
          return window.localStorage.getItem(LOCALE_STORAGE_KEY);
        } catch {
          return null;
        }
      })();
      const resolved =
        readCookieLocale() ??
        (isLocale(stored) ? stored : null) ??
        detectLocale(navigator.languages ?? [navigator.language]);
      setLocaleState(resolved);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // 隐私模式：忽略
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      locale,
      setLocale,
      toggleLocale: () => {
        const idx = LOCALES.indexOf(locale);
        setLocale(LOCALES[(idx + 1) % LOCALES.length]);
      },
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n 必须在 I18nProvider 内使用");
  return ctx;
}

/** 只要翻译函数时用这个，少解构一点 */
export function useT(): Ctx["t"] {
  return useI18n().t;
}