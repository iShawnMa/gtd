import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import "./globals.css";
import { I18nProvider } from "@/components/I18nProvider";
import {
  DEFAULT_LOCALE,
  HTML_LANG,
  LOCALE_COOKIE,
  isLocale,
  translate,
  type Locale,
} from "@/lib/i18n";

/**
 * 服务端只认 cookie（浏览器 localStorage 服务端看不到）。
 * 没有 cookie 时给默认语言，客户端挂载后再按 localStorage / 浏览器语言校正。
 */
async function readLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** 标题/lang 依赖每台设备的语言，整个应用按请求渲染（本地单用户，代价可忽略） */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await readLocale();
  const title = translate(locale, "app.docTitle");
  const description = translate(locale, "app.description");
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: translate(locale, "app.title"),
      type: "website",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await readLocale();
  return (
    // 浏览器扩展（如 crxemulator）会在水合前往 <html> 注入属性，
    // 只对该元素声明忽略属性差异，避免整页 hydration 报错。
    <html lang={HTML_LANG[locale]} className="h-full" suppressHydrationWarning>
      <body className="min-h-full" suppressHydrationWarning>
        <I18nProvider initialLocale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}