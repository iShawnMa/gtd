export type TaskStatus = "inbox" | "todo" | "doing" | "done";

export interface Task {
  id: string;
  title: string;
  notes: string;
  listId: string | null;
  /** 所属人（人员姓名），null 表示未指派 */
  owner: string | null;
  status: TaskStatus;
  priority: 0 | 1 | 2 | 3;
  /** 计划开始，本地时间 `YYYY-MM-DDTHH:mm`，null 表示未安排 */
  plannedStart: string | null;
  /** 计划结束，null 表示「时刻」型任务（只有开始时刻） */
  plannedEnd: string | null;
  /** 实际开始 */
  actualStart: string | null;
  /** 实际结束 */
  actualEnd: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
}

export interface Settings {
  /** 一天默认时长（分钟），用于自动补全结束时间 */
  defaultDuration: number;
  showActual: boolean;
  /** 番茄钟打断原因的可选列表（界面可配置，空数组时回落到内置默认值） */
  interruptReasons: string[];
}

export interface AppState {
  version: 1;
  tasks: Task[];
  lists: TaskList[];
  /** 已创建的人员名单（用于切换「所属人」） */
  owners: string[];
  settings: Settings;
  updatedAt: string;
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  inbox: "收件箱",
  todo: "待办",
  doing: "进行中",
  done: "已完成",
};

