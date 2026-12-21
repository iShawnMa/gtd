import { connection, NextResponse } from "next/server";
import { normalizeState } from "@/lib/storage";
import { DB_PATH, readState, writeState } from "@/lib/server/db";
import { isAuthed } from "@/lib/server/auth";

// 绝对路径与错误细节只在本机/显式开启时返回，线上默认不外泄
const EXPOSE_DEBUG =
  process.env.NODE_ENV !== "production" || process.env.GTD_EXPOSE_DEBUG === "1";

function fail(err: unknown, msg: string) {
  return NextResponse.json(
    EXPOSE_DEBUG ? { error: msg, detail: String(err) } : { error: msg },
    { status: 500 },
  );
}

export async function GET(req: Request) {
  // 每次请求都要读真实数据库，禁止任何静态化/预渲染
  await connection();
  if (!isAuthed(req)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  try {
    const state = readState();
    return NextResponse.json(
      EXPOSE_DEBUG ? { state, dbPath: DB_PATH } : { state },
    );
  } catch (err) {
    return fail(err, "读取数据库失败");
  }
}

export async function PUT(req: Request) {
  if (!isAuthed(req)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const state = normalizeState(body);
  if (!state) {
    return NextResponse.json({ error: "数据结构不合法：缺少 tasks 数组" }, { status: 400 });
  }

  try {
    writeState({ ...state, updatedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err, "写入数据库失败");
  }
}
