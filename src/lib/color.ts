export const LIST_COLORS = [
  "#2F6B57",
  "#3E5FA8",
  "#B4622F",
  "#8A5E9E",
  "#A8873B",
  "#4C7C90",
];

export const DEFAULT_LIST_COLOR = "#7A7F87";

export type TaskHue = { name: string; bg: string; edge: string; ink: string };

/**
 * 已完成任务的六色色板。
 * 浅底 bg 的明度统一在同一条带上（RGB 均值 638–680），只靠色相区分；
 * edge 用于左边条、实际时间细条与描边，ink 是浅底上的次要文字色。
 * 红色系（#F0ADA0）留给"正在进行/已超时未完成"，不进色板。
 */
export const TASK_HUES: TaskHue[] = [
  { name: "橙", bg: "#FBDCC2", edge: "#DB9A5E", ink: "#6B3C18" },
  { name: "黄", bg: "#F7EBC0", edge: "#C7A63A", ink: "#6A5415" },
  { name: "绿", bg: "#C9E7CE", edge: "#5FA97A", ink: "#1F4A31" },
  { name: "青", bg: "#C4E8E6", edge: "#4EA6A2", ink: "#14504E" },
  { name: "蓝", bg: "#CFE1F6", edge: "#5C86B4", ink: "#234263" },
  { name: "紫", bg: "#E3D6EF", edge: "#9A79B7", ink: "#463064" },
];

/** 任务 id 稳定映射到色板里的一个颜色：同一任务永远同色，便于对比计划与实际 */
export function hueOf(key: string): TaskHue {
  let h = 5381;
  for (let i = 0; i < key.length; i += 1) {
    h = (h * 33) ^ key.charCodeAt(i);
  }
  return TASK_HUES[Math.abs(h) % TASK_HUES.length];
}

/**
 * 按创建先后给每个任务排队取色（i % 6），比哈希更均匀：
 * 同一天相邻的任务不会撞成一片，新建任务只追加在队尾，已有任务颜色不变。
 */
export function hueMapOf<T extends { id: string; createdAt: string }>(
  tasks: T[],
): Map<string, TaskHue> {
  const sorted = [...tasks].sort((a, b) =>
    a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1,
  );
  const map = new Map<string, TaskHue>();
  sorted.forEach((task, i) => {
    map.set(task.id, TASK_HUES[i % TASK_HUES.length]);
  });
  return map;
}

/** 当前时刻仍在进行（未完成）的任务底色：桃红 */
export const NOW_COLOR = "#F0ADA0";
/** 桃红的描边/左边条 */
export const NOW_EDGE = "#CE7967";
/** 桃红条内的次要文字色 */
export const NOW_INK = "#6E2B22";

export const PRIORITY_COLOR: Record<number, string> = {
  0: "#9AA0A6",
  1: "#B4453A",
  2: "#C08A3E",
  3: "#4E7FA8",
};

export const PRIORITY_LABEL: Record<number, string> = {
  0: "无",
  1: "P0",
  2: "P1",
  3: "P2",
};

/** #RRGGBB + 透明度 -> rgba() */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return hex;
  const int = parseInt(m[1], 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}
