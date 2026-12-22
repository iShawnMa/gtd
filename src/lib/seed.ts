import type { AppState, Task, TaskList } from "./types";
import type { Locale } from "./i18n";
import { DEFAULT_INTERRUPT_REASONS } from "./pomodoro";
import { todayKey, toLocalInput, startOfDayKey } from "./time";
import { uid } from "./id";

const LISTS: Record<Locale, TaskList[]> = {
  zh: [
    { id: "list_work", name: "工作", color: "#2F6B57" },
    { id: "list_study", name: "学习", color: "#3E5FA8" },
    { id: "list_life", name: "生活", color: "#B4622F" },
  ],
  en: [
    { id: "list_work", name: "Work", color: "#2F6B57" },
    { id: "list_study", name: "Study", color: "#3E5FA8" },
    { id: "list_life", name: "Life", color: "#B4622F" },
  ],
};

const TITLES: Record<Locale, Record<string, string>> = {
  zh: {
    deepWork: "深度工作：把时间轴的原型跑通",
    standup: "站会",
    review: "需求评审",
    call: "客户电话",
    research: "调研同类工具的时间轴做法",
    reading: "阅读《深度工作》30 分钟",
    inbox: "清理收件箱与邮件",
  },
  en: {
    deepWork: "Deep work: get the timeline prototype running",
    standup: "Standup",
    review: "Requirements review",
    call: "Client call",
    research: "Research how other tools draw a timeline",
    reading: "Read Deep Work for 30 minutes",
    inbox: "Clear inbox and email",
  },
};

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

export function buildSeed(locale: Locale = "zh"): AppState {
  const key = todayKey();
  const w = TITLES[locale];
  const tasks: Task[] = [
    make({
      title: w.deepWork,
      listId: "list_work",
      status: "doing",
      priority: 1,
      plannedStart: at(key, 9, 0),
      plannedEnd: at(key, 11, 0),
      actualStart: at(key, 9, 8),
      actualEnd: at(key, 11, 12),
    }),
    make({
      title: w.standup,
      listId: "list_work",
      priority: 2,
      plannedStart: at(key, 10, 30),
    }),
    make({
      title: w.review,
      listId: "list_work",
      priority: 1,
      plannedStart: at(key, 13, 30),
      plannedEnd: at(key, 15, 0),
      actualStart: at(key, 13, 35),
      actualEnd: at(key, 15, 5),
    }),
    make({
      title: w.call,
      listId: "list_work",
      priority: 2,
      plannedStart: at(key, 14, 30),
      plannedEnd: at(key, 15, 30),
    }),
    make({
      title: w.research,
      listId: "list_study",
      priority: 3,
      status: "inbox",
    }),
    make({
      title: w.reading,
      listId: "list_life",
      status: "doing",
      priority: 3,
      plannedStart: at(key, 20, 0),
      plannedEnd: at(key, 21, 0),
      actualStart: at(key, 20, 6),
      actualEnd: at(key, 21, 18),
    }),
    make({
      title: w.inbox,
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
    lists: LISTS[locale],
    owners: [],
    settings: {
      defaultDuration: 60,
      showActual: true,
      interruptReasons: [...DEFAULT_INTERRUPT_REASONS],
    },
    updatedAt: new Date().toISOString(),
  };
}

