import { NextResponse } from "next/server";
import {
  authRequired,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  checkPin,
  isSecureRequest,
  issueSession,
} from "@/lib/server/auth";

/** 简单的内存限流：同一 IP 10 分钟内最多错 5 次 */
const FAIL_WINDOW_MS = 10 * 60 * 1000;
const FAIL_LIMIT = 5;
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}

function tooMany(ip: string): boolean {
  const b = buckets.get(ip);
  if (!b) return false;
  if (Date.now() > b.resetAt) {
    buckets.delete(ip);
    return false;
  }
  return b.count >= FAIL_LIMIT;
}

function noteFail(ip: string) {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || now > b.resetAt) {
    buckets.set(ip, { count: 1, resetAt: now + FAIL_WINDOW_MS });
    return;
  }
  b.count += 1;
}

export async function POST(req: Request) {
  if (!authRequired()) {
    return NextResponse.json({ ok: true, authRequired: false });
  }

  const ip = clientIp(req);
  if (tooMany(ip)) {
    return NextResponse.json(
      { error: "尝试次数过多，请 10 分钟后再试" },
      { status: 429 },
    );
  }

  let body: { pin?: unknown };
  try {
    body = (await req.json()) as { pin?: unknown };
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const pin = typeof body.pin === "string" ? body.pin : "";
  if (!checkPin(pin)) {
    noteFail(ip);
    return NextResponse.json({ error: "PIN 不正确" }, { status: 401 });
  }

  buckets.delete(ip);
  const res = NextResponse.json({ ok: true, authRequired: true });
  res.cookies.set(SESSION_COOKIE, issueSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

