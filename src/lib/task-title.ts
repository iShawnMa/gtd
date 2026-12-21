/** 任务标题允许留空（新建时就是空的），只在显示时给一个灰色占位文字 */
export function taskTitle(title: string): string {
  return title.trim() || "未命名任务";
}

export function taskTitleIsEmpty(title: string): boolean {
  return !title.trim();
}
