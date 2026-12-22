"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "./I18nProvider";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SESSION_URL = `${BASE_PATH}/api/auth/session`;
const LOGIN_URL = `${BASE_PATH}/api/auth/login`;

type Status = "checking" | "locked" | "open";

/**
 * PIN 登录门：服务端配置了 GTD_PIN 才启用。
 * - 未配置（本机开发）：直接放行
 * - 已登录：直接放行
 * - 未登录：只渲染数字键盘，不挂载应用，避免 401 刷屏
 */
export function LoginGate({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status>("checking");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(SESSION_URL, { cache: "no-store" });
        const json = (await res.json()) as { authRequired?: boolean; authed?: boolean };
        if (cancelled) return;
        setStatus(json.authRequired && !json.authed ? "locked" : "open");
      } catch {
        // 服务端不可达时放行，让应用自己的错误提示接管
        if (!cancelled) setStatus("open");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = useCallback(async () => {
    if (busy || !pin) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (res.ok) {
        setStatus("open");
        return;
      }
      // 服务端只回状态码，文案由前端按语言渲染
      setError(
        res.status === 401
          ? t("login.wrong")
          : res.status === 429
            ? t("login.tooMany")
            : t("login.failed", { status: res.status }),
      );
      setPin("");
    } catch {
      setError(t("login.error"));
    } finally {
      setBusy(false);
    }
  }, [busy, pin, t]);

  // 实体键盘同样可用（桌面端更快），触屏设备用下面的数字键
  useEffect(() => {
    if (status !== "locked") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") void submit();
      else if (/^\d$/.test(e.key)) setPin((p) => (p + e.key).slice(0, 8));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [status, submit]);

  const dots = useMemo(
    () =>
      Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full ${
            i < pin.length ? "bg-accent" : "bg-line"
          }`}
        />
      )),
    [pin.length],
  );

  if (status === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center text-[15px] text-muted">
        {t("login.checking")}
      </div>
    );
  }

  if (status === "open") return <>{children}</>;

  const keyCls =
    "num flex h-14 items-center justify-center rounded-lg border border-line bg-panel text-[22px] text-ink transition active:bg-accent-soft";

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-5 px-4 py-8">
      <div className="text-center">
        <div className="text-[22px] font-semibold text-ink">{t("app.title")}</div>
        <div className="mt-1 text-[14px] text-muted">{t("login.prompt")}</div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-line bg-panel px-5 py-3">
        {dots}
        <span className="num pl-1 text-[15px] text-muted">{pin.length}/8</span>
      </div>

      <div className="grid w-[300px] grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setError(null);
              setPin((p) => (p + k).slice(0, 8));
            }}
            className={keyCls}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setError(null);
            setPin("");
          }}
          className="flex h-14 items-center justify-center rounded-lg border border-line bg-paper text-[15px] text-muted"
        >
          {t("login.clear")}
        </button>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setPin((p) => (p + "0").slice(0, 8));
          }}
          className={keyCls}
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          className="flex h-14 items-center justify-center rounded-lg border border-line bg-paper text-[18px] text-ink-soft"
        >
          ⌫
        </button>
      </div>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={!pin || busy}
        className="h-12 w-[300px] rounded-lg bg-accent text-[17px] font-medium text-white transition disabled:opacity-45"
      >
        {busy ? t("login.submitting") : t("login.enter")}
      </button>

      <div className="h-5 text-[14px] text-danger">{error}</div>
    </div>
  );
}
