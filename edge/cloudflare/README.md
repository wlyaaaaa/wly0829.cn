# 实况边缘转发

`live.wly0829.cn/*` 由 Cloudflare Worker `wly-live` 转发。[worker.js](worker.js) 处理客户端的压缩偏好和原样传送的 gzip 流，[live.js](live.js) 负责路由、访客成品核验、回源与断连恢复。Wrangler 直接打包这两个文件。

只转发格式有效的 `X-Cockpit-Device`，不转发 Cookie 或 Set-Cookie。旧读口保留上游状态码。新读口回源遇到 502、504 先尝试恢复，失败时返回带连接状态的 503。业务 429 和允许透传的 503 保持原样。所有响应都带 `Cache-Control: no-store`。

在仓库根目录按[本地检查](../../docs/publish-and-scan.md#发版前的三项核对)运行 Wrangler 预演和测试。推送源码和发布静态站都不会更新 Worker。获准部署后按[独立发布与回读](../../docs/publish-and-scan.md#cloudflare-live-函数单独发布)操作。`LIVE_ORIGIN` 在 [wrangler.toml](wrangler.toml) 指向公开回源地址。部署使用 Wrangler 已登录的身份或由授权环境提供凭据。
