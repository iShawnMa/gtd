import { translate, type Locale } from "./i18n";

/** 任务标题允许留空（新建时就是空的），只在显示时给一个灰色占位文字 */
export function taskTitle(title: string, locale: Locale = "zh"): string {
  return title.trim() || translate(locale, "common.untitled");
}

export function taskTitleIsEmpty(title: string): boolean {
  return !title.trim();
}