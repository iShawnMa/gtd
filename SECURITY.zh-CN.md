# 安全策略

[English](SECURITY.md) · **简体中文**

## 这个项目默认是「无鉴权」的

如果不设置 `GTD_PIN`，所有接口（包括 `PUT /api/state` 的整库覆盖写）对任何能访问到端口的人都是开放的。仅本机 `npm run dev` 是安全的；**一旦通过 nginx 反代、内网穿透或公网 IP 暴露，必须先设置 `GTD_PIN` 与 `GTD_AUTH_SECRET`**（见 README 的部署章节）。

部署安全清单：

- [ ] `GTD_PIN` 已注入进程环境（standalone / pm2 **不读** `.env.local`），并用 `curl -s $BASE/api/auth/session` 确认返回 `"authRequired":true`
- [ ] `GTD_AUTH_SECRET` 是固定的 32 位随机串，不是每次启动随机生成
- [ ] Node 进程只监听 `127.0.0.1`，由 nginx 对外并启用 HTTPS（cookie 的 `Secure` 属性依赖 `X-Forwarded-Proto`）
- [ ] `GTD_DATA_DIR` 指向 Web 根目录之外，且目录权限仅运行用户可读写（库里是全部任务与番茄记录，无加密）
- [ ] 仓库里没有任何 `.env*`（除 `.env.example`）与 `*.db`

## 已知设计取舍（不是漏洞）

- 会话是一个 HMAC 签名的 cookie（`gtd_session`），**无服务端会话表，无法单独吊销**；轮换 `GTD_AUTH_SECRET` 才能让所有设备失效。
- 登录接口限流为进程内内存计数（5 次 / 10 分钟 / IP），重启即清零，多实例不共享。
- `PUT /api/state` 是整库覆盖写（前端全量提交），并发多标签页时以最后一次写入为准。

## 报告问题

发现安全问题请通过 GitHub Security Advisories（仓库 Security 标签页 → Report a vulnerability）私下提交，或在 Issue 中只描述影响、不贴可用利用代码。请勿在公开 Issue 中粘贴真实部署地址与凭据。