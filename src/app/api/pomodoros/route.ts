import { connection, NextResponse } from "next/server";
import { isAuthed } from "@/lib/server/auth";
import {
  createPomodoro,
  findRunning,
  listPomodoros,
  settleStale,
  summarize,
} from "@/lib/server/pomodoro";
import { MAX_MINUTES, MIN_MINUTES } from "@/lib/pomodoro";

const EXPOSE_DEBUG =
  process.env.NODE_ENV !== "production" || process.env.GTD_EXPOSE_DEBUG === "1";

function fail(err: unknown, msg: string) {
  return NextResponse.json(
    EXPOSE_DEBUG ? { error: msg, detail: String(err) } : { error: msg },
    { status: 500 },
  );
}

function isoParam(v: string | null): string | null {
  if (!v) return null;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString();
}

export async function GET(req: Request) {
  await connection();
  if (!isAuthed(req)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  try {
    settleStale();
    const url = new URL(req.url);
    const from = isoParam(url.searchParams.get("from"));
    const to = isoParam(url.searchParams.get("to"));
    const owner = url.searchParams.get("owner") || null;
    const limit = Number(url.searchParams.get("limit") ?? 50) || 50;

    const items = listPomodoros({ from, to, owner, limit });
    const stats = summarize({ from, to, owner });
    const running = findRunning();

    return NextResponse.json({
      items,
      stats,
      running,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    return fail(err, "读取番茄记录失败");
  }
}

export async function POST(req: Request) {
  if (!isAuthed(req)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const raw = body as {
    plannedMin?: unknown;
    owner?: unknown;
    taskId?: unknown;
    label?: unknown;
  };
  const plannedMin = Math.round(Number(raw?.plannedMin));
  if (!Number.isFinite(plannedMin) || plannedMin < MIN_MINUTES || plannedMin > MAX_MINUTES) {
    return NextResponse.json(
      { error: `时长必须是 ${MIN_MINUTES}–${MAX_MINUTES} 分钟的整数` },
      { status: 400 },
    );
  }

  try {
    settleStale();
    const running = findRunning();
    if (running) {
      return NextResponse.json(
        { error: "已有进行中的番茄", running },
        { status: 409 },
      );
    }
    const record = createPomodoro({
      plannedMin,
      owner: typeof raw?.owner === "string" && raw.owner.trim() ? raw.owner.trim() : null,
      taskId: typeof raw?.taskId === "string" && raw.taskId ? raw.taskId : null,
      label: typeof raw?.label === "string" ? raw.label : "",
    });
    const running2 = record.status === "running" ? record : findRunning();
    return NextResponse.json(
      { record, running: running2, serverNow: new Date().toISOString() },
      { status: 201 },
    );
  } catch (err) {
    return fail(err, "创建番茄记录失败");
  }
}