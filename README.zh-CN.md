<img src="public/logo.svg" width="88" height="88" alt="时间账本 logo" />

# 时间账本 · 带 24 小时时间轴的 GTD

[English](README.md) · **简体中文**

一个以 **24 小时横向时间轴**为主视图的 GTD 工具。任务不只是一个状态，它占据一段时间；把两者叠在一起，待办清单就变成了一本「这一天是怎么被用掉的」账本，配一个番茄钟，让注意力留在你计划的格子里。

- 前端：Next.js 16（App Router）+ React 19 + Tailwind CSS 4
- 后端：一组 Route Handler，状态用 `node:sqlite` 落在 SQLite 里，不依赖任何外部服务
- 部署：自托管（nginx + pm2 + standalone）或 Vercel，取舍见下
- 界面语言：**中文 / English**，顶部按钮即时切换，无需刷新

## 功能

- **任务**：快速录入（回车进收件箱）、未安排/已完成分组、清单与优先级、状态流转、删除。
- **所属人**：每个任务可以指派给某个人；工具栏在「某个人」与「所有人」之间切换，时间轴、侧边任务栏、统计都跟着变。
- **两套时间**：计划开始/结束 与 实际开始/结束，用日期时间选择器编辑，改完即存。
- **时间轴**：区间任务画成条形（宽度=时长）；只有开始时间的任务在轴上画一条竖线加胶囊标签；重叠自动分泳道并加斜纹；红色「现在」线每 30 秒刷新；在空白处拖拽可放大选区（吸附到 15 分钟）。
- **颜色语义**：已完成填竹篁绿 `#B9DEC9`；今天未完成且开始时间已过的填桃红 `#F0ADA0`（欠账提醒）；未到点保留清单色。
- **统计**：时间利用率（实际占用 / 视窗时长）、计划排班、时间冲突、空闲块、按清单的时间分配、执行偏差，都按当前视窗重算。
- **番茄钟** 在 `/timer`：预设 15/30/45/60 分钟，自定义 15–120 分钟；打断必须选原因并立即结束本次番茄；被打断的番茄计入专注分钟，但不计入完成数；统计含完成数、中断率与原因 Top。
- **标题栏**：看板页显示「此刻正落在计划区间内」的未完成任务名（多个时滚动）；番茄钟页在进行中时按秒倒计时。
- **中英双语**：点顶栏语言按钮即可整套界面切换中/英（日期、星期、优先级、番茄钟文案、统计与错误提示都在内）。选择存在 cookie 与 `localStorage`，首次访问按浏览器语言兜底。
- **PIN 登录**：设置 `GTD_PIN` 后出现数字键盘登录，凭 HMAC 签名的 cookie 保持 30 天。

## 快速开始

需要 **Node.js ≥ 22**（在 v22.23.2 上验证）。`node:sqlite` 仍是实验特性，启动时出现 `ExperimentalWarning: SQLite is an experimental feature` 属正常；如果你的 Node 版本需要，可加 `--experimental-sqlite` 启动。

```bash
git clone git@github.com:iShawnMa/gtd.git && cd gtd
npm install
npm run dev          # http://localhost:3000
```

数据库为空时首次打开会种下 3 个清单和 7 条示例任务（按当前界面语言生成）。生产构建：

```bash
npm run build
npm start
```

## 环境变量

把 `.env.example` 复制成 `.env.local`（已在 gitignore 里）按需填写：

| 变量 | 生效时机 | 说明 |
|---|---|---|
| `NEXT_PUBLIC_BASE_PATH` | **构建时** | 子路径部署，如 `/gtd`；留空表示根路径。改了要重新构建 |
| `NEXT_OUTPUT` | **构建时** | `standalone` 会产出 `.next/standalone/server.js`（给 nginx + pm2 用）；Vercel 留空 |
| `GTD_PIN` | 运行时 | 打开 PIN 登录；留空则完全不做鉴权 |
| `GTD_AUTH_SECRET` | 运行时 | 会话 cookie 的 HMAC 密钥，32 位随机串；不填时由 PIN 派生 |
| `GTD_DATA_DIR` | 运行时 | SQLite 目录，默认 `<cwd>/data`；standalone 下必须放在构建产物之外 |
| `GTD_DEV_ORIGINS` | 开发时 | 额外允许跨域访问开发服务器的局域网主机，逗号分隔 |

> **注意**：`next dev` 和 `next build` 会读 `.env.local`，但 **`node server.js` 与 pm2 托管的 standalone 不读**。生产环境要把 `GTD_PIN`、`GTD_AUTH_SECRET`、`GTD_DATA_DIR` 注入进程环境，否则鉴权会静默失效、所有接口对外裸奔，而界面看上去完全正常。

> ⚠️ **安全**：不设 `GTD_PIN` 时，所有接口（含整份状态覆盖写入）对任何能连到端口的人开放。这只适合本机开发。对外暴露前请按下面的部署章节配置，细节见 [SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 数据

- 文件：`GTD_DATA_DIR/gtd.db`（WAL 模式，另有 `-wal` / `-shm`）。表：`tasks`、`lists`、`settings`、`meta`、`pomodoros`。
- SQLite 为准，浏览器 `localStorage`（键 `gtd.state.v1`）是镜像与离线兜底，服务端不可达时界面照常能开。
- 重置：删掉 `gtd.db`（连 `-wal`/`-shm`）后刷新。
- 导出/导入：右上角齿轮（系统菜单）里，和清单管理、人员管理放在一起。

### API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/state` | 读取整份状态 |
| PUT | `/api/state` | 覆盖整份状态（单事务：先清空再插入） |
| GET | `/api/auth/session` | `{ authRequired, authed }` |
| POST | `/api/auth/login` | `{ pin }` → 写入 cookie；限流 5 次 / 10 分钟 |
| POST | `/api/auth/logout` | 清除 cookie |
| GET | `/api/pomodoros` | `{ items, stats, running, serverNow }` |
| POST | `/api/pomodoros` | 开始一个番茄（已有进行中的返回 409） |
| GET/PATCH | `/api/pomodoros/{id}` | 读单个 / 结束它（`completed`、带原因的 `interrupted`、`cancelled`） |

## 部署方案一：Vercel

```bash
# 导入仓库即可，框架会自动识别为 Next.js
```

- 环境变量只设 `GTD_PIN` 与 `GTD_AUTH_SECRET`；`NEXT_PUBLIC_BASE_PATH` 和 `NEXT_OUTPUT` **留空**。
- 必须清楚的限制：Vercel 函数文件系统是**只读**的（除 `/tmp`，且实例间不共享）。本项目把状态写在 SQLite 文件里，所以 **`/api/state` 的写入在 Vercel 上会失败**。实际效果是界面能用、数据存在每个浏览器自己的 `localStorage` 里 —— 一台设备一份，互不同步。
- 要真正的持久化，请用下面的自托管方案，或把 `src/lib/server/db.ts` 换成托管数据库（Postgres、Turso 等）。

## 部署方案二：nginx + pm2 + standalone（推荐，数据留在自己机器）

### 1. 构建

```bash
npm ci
NEXT_OUTPUT=standalone NEXT_PUBLIC_BASE_PATH=/gtd \
  NODE_OPTIONS=--max-old-space-size=2048 npm run build
```

`npm run build` = `next build && node scripts/css-legacy-postbuild.cjs`；第二步把 Tailwind v4 输出的 `@layer`、`color-mix()`、`oklab()` 降级，好让 Chromium 91 这类内嵌浏览器也能解析。看到 `[css-legacy] … @layer 0` 就说明生效了。

### 2. 组装发布目录

`next build` 不会把静态资源与 `public/` 拷进 standalone 包，而且**必须删掉包里自带的 `data` 目录**（否则进程打开一个空库，看起来像数据丢了）：

```bash
cd .next/standalone
cp -r ../static .next/static
cp -r ../../public ./public
rm -rf ./data
```

### 3. 用 pm2 启动

```js
// ecosystem.config.js
module.exports = {
  apps: [
    {
      name: "gtd",
      cwd: "/var/www/gtd/standalone",
      script: "server.js",
      instances: 1,               // SQLite 单写者，不要开 cluster
      env: {
        NODE_ENV: "production",
        HOSTNAME: "127.0.0.1",
        PORT: 3001,
        GTD_PIN: "your-6-digit-pin",
        GTD_AUTH_SECRET: "your-32-char-random-string",
        GTD_DATA_DIR: "/var/lib/gtd",   // 必须在发布目录之外
      },
    },
  ],
};
```

```bash
sudo mkdir -p /var/lib/gtd && sudo chown -R $USER /var/lib/gtd
pm2 start ecosystem.config.js && pm2 save
```

改过环境变量必须 `pm2 restart gtd --update-env`，否则进程还用着旧的。

### 4. nginx 反向代理

```nginx
server {
    listen 443 ssl;
    server_name example.com;

    # 子路径部署：proxy_pass 末尾不要带斜杠，否则前缀被剥掉，_next 全 404
    location /gtd {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### 5. 验证

```bash
curl -s http://127.0.0.1:3001/gtd/api/auth/session   # 期望 {"authRequired":true,"authed":false}
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/gtd/   # 200
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/gtd/api/state  # 401
```

### 6. 不动数据地升级

```bash
# 构建出新版本后
cp -r .next/static  .next/standalone/.next/static
cp -r public        .next/standalone/public
rm -rf .next/standalone/data
pm2 restart gtd --update-env
```

`pomodoros` 表在启动时用 `CREATE TABLE IF NOT EXISTS` 建，没有手工迁移步骤。

## 排错

| 现象 | 原因 | 处理 |
|---|---|---|
| 完全不弹 PIN 登录 | standalone 不读 `.env.local` | 把 `GTD_PIN` 注入进程环境，再 `pm2 restart --update-env` |
| 每次重启都要重新登录 | `GTD_AUTH_SECRET` 每次启动随机或缺失 | 在环境里固定它 |
| 页面能开但没样式 / `_next` 404 | `proxy_pass` 末尾带了斜杠 | 改成 `proxy_pass http://127.0.0.1:3001;` |
| 数据像丢了 | 进程打开了空的 `.next/standalone/data` 库 | 把 `GTD_DATA_DIR` 指向真实数据目录 |
| 前端请求 `/api` 而不是 `/gtd/api` | 构建时没带 `NEXT_PUBLIC_BASE_PATH` | 带上变量重新构建 |

## 项目结构

```
src/app              页面入口（/ 看板、/timer 番茄钟）、/api 路由、主题 token
src/components       侧边任务栏、任务面板、时间轴、统计、番茄钟、PIN 登录、i18n Provider
src/lib              类型/时间/排布/统计/存储/配色/示例数据、i18n 字典、apiUrl 前缀
src/lib/server       SQLite 访问、会话鉴权、番茄钟服务
src/store            单一 store（useReducer + Context，300ms 防抖写库）
scripts              Tailwind v4 → 旧浏览器 CSS 降级、i18n 字典检查
```

## 开发

```bash
npm run dev        # 开发服务器
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
```

每次 push 都会在 Node 22 上跑 `.github/workflows/ci.yml`：`npm ci` → typecheck → lint → build。锁文件里的 `resolved` 全部指向 `registry.npmjs.org`；如果你那边官方源慢，本地可用 `npm ci --registry=https://registry.npmmirror.com`（不会改写锁文件）。

> 旧浏览器兼容：`scripts/css-legacy-postbuild.cjs` 在 `next build` 后处理 CSS，把 `@layer`、`color-mix()`、`oklab()` 降级，目标浏览器取自 `package.json` 的 `browserslist`（默认 `chrome >= 91`）。用户都在现代浏览器上就可以去掉这一步。

### 新增一门语言

`src/lib/i18n.ts` 是唯一的文案源：每种语言一张扁平的 `key → 文案` 表，配一个支持 `{占位符}` 替换的 `translate()`。加语言时扩展 `LOCALES`/`MESSAGES`，然后跑：

```bash
node scripts/i18n-check.cjs   # 报告缺 key 以及代码里用到但没定义的 key
```

## 安全

不设置 `GTD_PIN` 与 `GTD_AUTH_SECRET` 时应用是「无鉴权」的。对外暴露前请先读 [SECURITY.zh-CN.md](SECURITY.zh-CN.md)（[English](SECURITY.md)）。

## 许可证

[MIT](LICENSE)