"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  DEFAULT_LOCALE,
  HTML_LANG,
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
 * 这台设备真正该用的语言：cookie → localStorage → 浏览器语言。
 * 首屏示例数据（清单名、示例任务）也用它，所以别用 provider 里的 locale 代替——
 * 那个值来自服务端 cookie，新访客身上永远是默认语言。
 */
export function resolveBrowserLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const stored = (() => {
    try {
      return window.localStorage.getItem(LOCALE_STORAGE_KEY);
    } catch {
      return null;
    }
  })();
  return (
    readCookieLocale() ??
    (isLocale(stored) ? stored : null) ??
    detectLocale(navigator.languages ?? [navigator.language])
  );
}

/**
 * 语言解析顺序：服务端 cookie（initialLocale）→ cookie → localStorage → 浏览器语言。
 * 首帧直接用服务端算好的语言（服务端 HTML 与客户端一致，不会有 hydration 差异），
 * 挂载后再按 localStorage / 浏览器语言校正一次，兼容只有 localStorage 的老用户。
 */
export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale ?? DEFAULT_LOCALE);

  useEffect(() => {
    // 放到下一轮事件循环再写：避免在 effect 内同步 setState 触发级联渲染
    const id = window.setTimeout(() => {
      setLocaleState(resolveBrowserLocale());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[locale];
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