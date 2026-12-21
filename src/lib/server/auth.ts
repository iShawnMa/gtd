/**
 * 极简会话鉴权：一个 PIN + HMAC 签名的 cookie，不引入账号体系。
 * - GTD_PIN 未配置时整个鉴权关闭（本机开发不受影响）
 * - GTD_AUTH_SECRET 可选，未配置时由 PIN 派生；换 PIN 即让所有旧会话失效
 * 注意：容器启动后 env 才注入，所以全部按需读取，不在模块顶层缓存。
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "gtd_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 天，移动端/嵌入式浏览器登录一次长期有效

export function authPin(): string {
  return (process.env.GTD_PIN ?? "").trim();
}

export function authRequired(): boolean {
  return authPin().length > 0;
}

function secret(): string {
  return process.env.GTD_AUTH_SECRET?.trim() || `gtd-session:${authPin()}`;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** 令牌格式：<签发秒>.<随机串>.<签名> */
export function issueSession(now = Date.now()): string {
  const ts = String(Math.floor(now / 1000));
  const nonce = randomBytes(8).toString("base64url");
  const payload = `${ts}.${nonce}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySession(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [ts, nonce, sig] = parts;
  const payload = `${ts}.${nonce}`;
  const expect = sign(payload);
  if (sig.length !== expect.length) return false;
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return false;
  const issued = Number(ts);
  if (!Number.isFinite(issued)) return false;
  const age = Date.now() / 1000 - issued;
  return age >= 0 && age < SESSION_MAX_AGE;
}

export function checkPin(pin: string): boolean {
  const expected = authPin();
  if (!expected) return true;
  const a = Buffer.from(pin.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && a.equals(b);
}

/** 只有 https（或反代声明 https）时才加 Secure，否则局域网 http 访问时 cookie 存不住 */
export function isSecureRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function isAuthed(req: Request): boolean {
  if (!authRequired()) return true;
  const cookie = req.headers.get("cookie") ?? "";
  const hit = cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`));
  if (!hit) return false;
  return verifySession(decodeURIComponent(hit.slice(SESSION_COOKIE.length + 1)));
}
