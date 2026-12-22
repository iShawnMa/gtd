import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { I18nProvider } from "@/components/I18nProvider";

export const metadata: Metadata = {
  title: "时间账本 · GTD 时间利用可视化",
  description:
    "本地离线的 GTD 任务管理：计划与两套时间，24 小时时间轴可视化时间利用效率。",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    // 浏览器扩展（如 crxemulator）会在水合前往 <html> 注入属性，
    // 只对该元素声明忽略属性差异，避免整页 hydration 报错。
    <html lang="zh-CN" className="h-full" suppressHydrationWarning>
      <body className="min-h-full" suppressHydrationWarning>
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}