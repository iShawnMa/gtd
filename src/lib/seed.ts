import type { AppState, Task, TaskList } from "./types";
import { todayKey, toLocalInput, startOfDayKey } from "./time";
import { uid } from "./id";

const LISTS: TaskList[] = [
  { id: "list_work", name: "工作", color: "#2F6B57" },
  { id: "list_study", name: "学习", color: "#3E5FA8" },
  { id: "list_life", name: "生活", color: "#B4622F" },
];

function at(key: string, hour: number, minute = 0): string {
  const d = startOfDayKey(key);
  d.setHours(hour, minute, 0, 0);
  return toLocalInput(d);
}

function make(partial: Partial<Task> & { title: string }): Task {
  const now = new Date().toISOString();
  return {
    id: uid(),
    title: partial.title,
    notes: partial.notes ?? "",
    listId: partial.listId ?? null,
    owner: partial.owner ?? null,
    status: partial.status ?? "todo",
    priority: partial.priority ?? 0,
    plannedStart: partial.plannedStart ?? null,
    plannedEnd: partial.plannedEnd ?? null,
    actualStart: partial.actualStart ?? null,
    actualEnd: partial.actualEnd ?? null,
    createdAt: now,
    updatedAt: now,
    completedAt: partial.completedAt ?? null,
  };
}

export function buildSeed(): AppState {
  const key = todayKey();
  const tasks: Task[] = [
    make({
      title: "深度工作：把时间轴的原型跑通",
      listId: "list_work",
      status: "doing",
      priority: 1,
      plannedStart: at(key, 9, 0),
      plannedEnd: at(key, 11, 0),
      actualStart: at(key, 9, 8),
      actualEnd: at(key, 11, 12),
    }),
    make({
      title: "站会",
      listId: "list_work",
      priority: 2,
      plannedStart: at(key, 10, 30),
    }),
    make({
      title: "需求评审",
      listId: "list_work",
      priority: 1,
      plannedStart: at(key, 13, 30),
      plannedEnd: at(key, 15, 0),
      actualStart: at(key, 13, 35),
      actualEnd: at(key, 15, 5),
    }),
    make({
      title: "客户电话",
      listId: "list_work",
      priority: 2,
      plannedStart: at(key, 14, 30),
      plannedEnd: at(key, 15, 30),
    }),
    make({
      title: "调研同类工具的时间轴做法",
      listId: "list_study",
      priority: 3,
      status: "inbox",
    }),
    make({
      title: "阅读《深度工作》30 分钟",
      listId: "list_life",
      status: "doing",
      priority: 3,
      plannedStart: at(key, 20, 0),
      plannedEnd: at(key, 21, 0),
      actualStart: at(key, 20, 6),
      actualEnd: at(key, 21, 18),
    }),
    make({
      title: "清理收件箱与邮件",
      listId: "list_work",
      status: "done",
      plannedStart: at(key, 8, 20),
      plannedEnd: at(key, 8, 45),
      actualStart: at(key, 8, 20),
      actualEnd: at(key, 8, 42),
      completedAt: new Date().toISOString(),
    }),
  ];

  return {
    version: 1,
    tasks,
    lists: LISTS,
    owners: [],
    settings: { defaultDuration: 60, showActual: true },
    updatedAt: new Date().toISOString(),
  };
}

