import type { NextConfig } from "next";

/**
 * 子路径部署：构建时给 NEXT_PUBLIC_BASE_PATH=/gtd 即挂到 https://example.com/gtd/，
 * 前端请求 /api/* 也读同一个变量（见 src/lib/api.ts、src/lib/storage.ts）。
 * 不设（或设为空串）就是根路径部署——Vercel 默认就是这种。
 */
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim().replace(/\/+$/, "");

/**
 * 独立产物（nginx + pm2 自托管那套）需要 `output: "standalone"`；
 * Vercel / 普通 next start 不需要，所以交给环境变量控制：
 *   NEXT_OUTPUT=standalone npm run build → .next/standalone/server.js
 */
const standalone = process.env.NEXT_OUTPUT === "standalone";

/**
 * 局域网 / 手机 / 平板访问 dev server 时，Next 默认拦截跨源资源。
 * 默认只放行 *.local，需要额外放行时用逗号分隔：
 *   GTD_DEV_ORIGINS=192.168.1.10,192.168.1.10:3000
 */
const devOrigins = (process.env.GTD_DEV_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  basePath: basePath || undefined,
  output: standalone ? "standalone" : undefined,
  // 不要把本地数据库/备份打进产物
  outputFileTracingExcludes: {
    "/*": ["./data/**/*", "./data-backup*/**/*", "./*.db", "./*.db-wal", "./*.db-shm"],
  },
  allowedDevOrigins: ["*.local", ...devOrigins],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;