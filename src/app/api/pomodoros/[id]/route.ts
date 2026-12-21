import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/server/auth";
import { closePomodoro, getPomodoro, settleStale } from "@/lib/server/pomodoro";
import type { PomodoroStatus } from "@/lib/pomodoro";

const EXPOSE_DEBUG =
  process.env.NODE_ENV !== "production" || process.env.GTD_EXPOSE_DEBUG === "1";

const ALLOWED: PomodoroStatus[] = ["completed", "interrupted", "cancelled"];

function fail(err: unknown, msg: string) {
  return NextResponse.json(
    EXPOSE_DEBUG ? { error: msg, detail: String(err) } : { error: msg },
    { status: 500 },
  );
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAuthed(req)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    settleStale();
    const record = getPomodoro(id);
    if (!record) return NextResponse.json({ error: "记录不存在" }, { status: 404 });
    return NextResponse.json({ record, serverNow: new Date().toISOString() });
  } catch (err) {
    return fail(err, "读取番茄记录失败");
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAuthed(req)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }
  const raw = body as {
    status?: unknown;
    reason?: unknown;
    note?: unknown;
    focusSec?: unknown;
  };
  const status = String(raw?.status ?? "") as PomodoroStatus;
  if (!ALLOWED.includes(status)) {
    return NextResponse.json(
      { error: "status 只能是 completed / interrupted / cancelled" },
      { status: 400 },
    );
  }
  if (status === "interrupted" && !String(raw?.reason ?? "").trim()) {
    return NextResponse.json({ error: "被打断必须记录原因" }, { status: 400 });
  }

  try {
    const record = closePomodoro(id, {
      status,
      reason: typeof raw?.reason === "string" ? raw.reason.slice(0, 200) : null,
      note: typeof raw?.note === "string" ? raw.note.slice(0, 500) : null,
      focusSec: typeof raw?.focusSec === "number" ? raw.focusSec : undefined,
    });
    if (!record) return NextResponse.json({ error: "记录不存在" }, { status: 404 });
    return NextResponse.json({ record, serverNow: new Date().toISOString() });
  } catch (err) {
    return fail(err, "更新番茄记录失败");
  }
}