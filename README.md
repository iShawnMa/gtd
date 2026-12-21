<img src="public/logo.svg" width="88" height="88" alt="时间账本 logo" />

# 时间账本 · GTD 时间利用可视化

以**一天 24 小时横轴**为主视图的 GTD 工具。任务既有状态，也有"占哪段时间"的位置——把待办清单变成一张可读的时间账本，再配一个番茄钟把注意力落在具体时段上。

- 前端：Next.js 16（App Router）+ React 19 + Tailwind CSS 4
- 后端：只有一个 Route Handler，数据落在 SQLite（`node:sqlite`，零外部依赖）
- 部署：单机自托管（nginx + pm2 + standalone）或 Vercel（见下方取舍说明）

## 功能

- **任务管理**：快速录入（回车进收件箱）、未完成/已完成两组、清单与优先级、状态流转、删除。
- **所属人**：任务可归属到人，顶栏按「某个人 / 所有人」切换，时间轴与侧栏、统计一起变。
- **两套时间**：计划开始/结束 + 实际开始/结束，日期时间选择器改完即存。
- **时间轴**：区间任务画横条（宽度 = 时长）；只填开始时间的任务在该时刻引竖线 + 胶囊标签；重叠自动分泳道并标斜纹；now 红线 30s 刷新；拖选区间放大（吸附 15 分钟）。
- **颜色语义**：已完成整条竹篁绿 `#B9DEC9`；今天里未完成且已到点的任务整条桃红 `#F0ADA0`（欠账提醒）；未到点用清单色。
- **效率指标**：时间利用率（实际占用 / 视窗总时长）、计划排班、时间冲突、空闲块、清单时间分配、执行偏差，全部随视窗实时重算。
- **番茄钟** `/timer`：预设 15/30/45/60 分钟与 15–120 自定义；被打断时记录原因并结束当前番茄；打断计入专注分钟但不计入完成数；统计完成/打断率与原因 Top。
- **浏览器标题栏**：看板页显示"此刻正在计划区间内且未完成"的任务名（多个滚动），番茄页有计时时按秒倒计时。
- **PID 无账号鉴权**：设了 `GTD_PIN` 就出现数字键盘登录，HMAC 签名 cookie 30 天有效。

## 快速开始

要求 **Node.js ≥ 22**（本项目在 v22.23.2 上验证）。`node:sqlite` 目前仍是实验特性，启动时打印 `ExperimentalWarning: SQLite is an experimental feature` 属正常；如果你的 Node 版本要求显式开启，启动脚本加 `--experimental-sqlite`。

```bash
git clone git@github.com:iShawnMa/gtd.git && cd gtd
npm install
npm run dev          # http://localhost:3000
```

首次打开若库为空，会写入 3 个清单 + 7 条示例任务。生产构建：

```bash
npm run build
npm start
```

## 环境变量

复制 `.env.example` 为 `.env.local`（已被 `.gitignore` 忽略），按需填：

| 变量 | 生效时机 | 说明 |
|---|---|---|
| `NEXT_PUBLIC_BASE_PATH` | **构建期** | 子路径部署，如 `/gtd`；留空即根路径。改了必须重新构建 |
| `NEXT_OUTPUT` | **构建期** | `standalone` 生成 `.next/standalone/server.js`（nginx+pm2 用）；Vercel 留空 |
| `GTD_PIN` | 运行期 | 设置后启用 PIN 登录；留空 = 不鉴权 |
| `GTD_AUTH_SECRET` | 运行期 | cookie 的 HMAC 密钥，32 位随机串；不填则由 PIN 派生 |
| `GTD_DATA_DIR` | 运行期 | SQLite 目录，默认 `<cwd>/data`；standalone 部署务必指向产物之外 |
| `GTD_DEV_ORIGINS` | 开发期 | 额外放行跨源的局域网地址，逗号分隔 |

> **坑点**：`next dev` / `next build` 会读 `.env.local`，但 **`node server.js`、pm2 启动的 standalone 不会读**。线上必须把 `GTD_PIN`、`GTD_AUTH_SECRET`、`GTD_DATA_DIR` 注入进程环境，否则鉴权静默失效、接口裸奔但界面一切正常。

> ⚠️ **安全**：不设 `GTD_PIN` 时所有接口（含整库覆盖写）对任何能访问端口的人开放，只适合本机开发。对外暴露前请按下文部署章节设好 PIN 与 secret，细节见 [SECURITY.md](SECURITY.md)。

## 数据

- 文件：`GTD_DATA_DIR` 下 `gtd.db`（WAL 模式，含 `-wal` / `-shm`）。表：`tasks`、`lists`、`settings`、`meta`、`pomodoros`。
- 主存 SQLite，浏览器 `localStorage`（键 `gtd.state.v1`）作镜像与离线兜底；服务端不可达时前端仍能读本地。
- 重置：删掉 `gtd.db`（含 `-wal`/`-shm`）后刷新页面。
- 导出/导入：界面右上角「数据」。

### 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/state` | 读全量状态 |
| PUT | `/api/state` | 整库覆盖写（单事务，先清空再插入） |
| GET | `/api/auth/session` | `{ authRequired, authed }` |
| POST | `/api/auth/login` | `{ pin }` → 种 cookie；5 次/10 分钟限流 |
| POST | `/api/auth/logout` | 清 cookie |
| GET | `/api/pomodoros` | `{ items, stats, running, serverNow }` |
| POST | `/api/pomodoros` | 开始一个番茄（已有 running 返回 409） |
| GET/PATCH | `/api/pomodoros/{id}` | 查单条 / 结束（`completed` / `interrupted` 带 reason / `cancelled`） |

## 部署方式一：Vercel

```bash
# 直接导入仓库，框架自动识别为 Next.js
```

- 环境变量：只设 `GTD_PIN`、`GTD_AUTH_SECRET`；`NEXT_PUBLIC_BASE_PATH` 与 `NEXT_OUTPUT` **留空**。
- 必须知道的限制：Vercel 的函数文件系统是**只读**的（除 `/tmp` 且不跨实例存活），本项目把状态写在 SQLite 文件里，因此 **Vercel 上 `/api/state` 的写会失败**。实际效果：页面可用、数据落在浏览器 `localStorage`（每台设备各自一份），没有跨设备同步。
- 想要真正持久化，用下面的自托管方案，或把 `src/lib/server/db.ts` 换成托管数据库（Postgres/Turso 等）。

## 部署方式二：nginx + pm2 + standalone（推荐，数据留自己机器）

### 1. 构建产物

```bash
npm ci
NEXT_OUTPUT=standalone NEXT_PUBLIC_BASE_PATH=/gtd \
  NODE_OPTIONS=--max-old-space-size=2048 npm run build
```

`npm run build` = `next build && node scripts/css-legacy-postbuild.cjs`（后者把 Tailwind v4 的 `@layer`、`color-mix()`、`oklab()` 降级，兼容 Chromium 91 这类嵌入式浏览器；日志出现 `[css-legacy] … @layer 0` 即正常）。

### 2. 组装发布目录

`next build` 不会把静态资源和 `public` 自动拷进 standalone，需要手动补，并且**必须清掉产物里的 `data`**（否则进程会读到空库，看上去"数据丢了"）：

```bash
cd .next/standalone
cp -r ../static .next/static
cp -r ../../public ./public
rm -rf ./data
```

### 3. pm2 启动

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
        GTD_PIN: "改成你的6位PIN",
        GTD_AUTH_SECRET: "改成32位随机串",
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

改了 env 之后必须 `pm2 restart gtd --update-env`，否则进程拿的还是旧值。

### 4. nginx 反代

```nginx
server {
    listen 443 ssl;
    server_name example.com;

    # 子路径部署：proxy_pass 结尾不要加斜杠，否则前缀会被吞掉、/_next 全 404
    location /gtd {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### 5. 验收

```bash
curl -s http://127.0.0.1:3001/gtd/api/auth/session   # 期望 {"authRequired":true,"authed":false}
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/gtd/   # 200
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/gtd/api/state  # 401
```

### 6. 升级（不动数据）

```bash
# 新版本构建好后
cp -r .next/static  .next/standalone/.next/static
cp -r public        .next/standalone/public
rm -rf .next/standalone/data
pm2 restart gtd --update-env
```

`pomodoros` 表在进程启动时 `CREATE TABLE IF NOT EXISTS` 自动创建，无需手工迁移。

## 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 打开就能进，没要 PIN | standalone 没读 `.env.local` | 把 `GTD_PIN` 注入进程环境后 `pm2 restart --update-env` |
| 登录后重启又掉线 | `GTD_AUTH_SECRET` 每次启动随机/未固定 | 固定写进环境变量 |
| 有内容无样式 / `_next` 404 | `proxy_pass` 写了尾斜杠 | 改成 `proxy_pass http://127.0.0.1:3001;` |
| 页面上数据像丢了 | 进程读的是 `.next/standalone/data` 空库 | 设 `GTD_DATA_DIR` 指向真实数据目录 |
| 前端请求跑到 `/api` 而不是 `/gtd/api` | 构建时没带 `NEXT_PUBLIC_BASE_PATH` | 带变量重新构建 |

## 项目结构

```
src/app              页面入口（/ 看板、/timer 番茄钟）、/api Route Handler、主题 token
src/components       侧栏、抽屉、时间轴、指标、番茄钟、登录门
src/lib              类型/时间/布局/指标/存储/配色/示例数据、apiUrl 前缀
src/lib/server       SQLite 连接读写、会话鉴权、番茄钟服务
src/store            单一 store（useReducer + Context，300ms 防抖写入）
scripts              Tailwind v4 → 老浏览器 CSS 降级
```

## 开发

```bash
npm run dev        # 开发服务
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
```

提交会跑 `.github/workflows/ci.yml`（Node 22：`npm ci` → typecheck → lint → build）。依赖锁文件的 `resolved` 全部指向官方源 `registry.npmjs.org`，国内拉包慢可临时用 `npm ci --registry=https://registry.npmmirror.com`（不改锁文件）。

> 老浏览器兼容：`scripts/css-legacy-postbuild.cjs` 会在 `next build` 之后把 Tailwind v4 的 `@layer`、`color-mix()`、`oklab()` 降级，目标取自 `package.json` 的 `browserslist`（默认 chrome >= 91）。如果你的用户都是现代浏览器，可以去掉这一步。

## License

[MIT](LICENSE)