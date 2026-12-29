# 实况边缘转发的 Cloudflare 备用入口

本目录不自动发布。切换后网页仍读 `live.wly0829.cn`。两端共用[现役处理函数](../edgeone/edge-functions/%5B%5Bpath%5D%5D.js)，Wrangler（Cloudflare 命令行工具）构建时去掉腾讯云专用的读超时参数，保留原有的请求取消计时器。已经压缩的正文按 [Workers 的响应规则](https://developers.cloudflare.com/workers/runtime-apis/response/) 原样传送。

配对只传符合格式的 `X-Cockpit-Device`。两端都不转发 Cookie 或 Set-Cookie。旧入口保留上游状态码。新读口对 502、504 先按原规则尝试恢复，失败时返回带连接状态的 503。允许原样返回的业务 503 和 429 照旧。所有响应均禁止缓存。

## 本地核对

在仓库根目录用 Node.js 运行。以下命令只生成本地文件和测试结果，部署工具需已安装。

```powershell
npx wrangler deploy --dry-run --config edge/cloudflare/wrangler.toml
node --test tests/cloudflare-live.test.mjs tests/live-quota.test.mjs
node --import ./tests/cloudflare-edge-loader.mjs --test tests/cockpit-edge.test.mjs tests/live-edge.test.mjs tests/live-w25-edge-oss-fix.test.mjs tests/live-client-offline.test.mjs tests/live-ledger-origin-sync.test.mjs tests/fx-b1-usage-edge.test.cjs
```

单跑最后一条前先执行 `node edge/cloudflare/build.mjs`，生成的 `edge/cloudflare/dist/live.js` 不入库。测试适配器使用 Node.js 的 `registerHooks`。

## 3 分钟切换清单

只在获准切换后操作。3 分钟是操作预算，[域名缓存更新](https://developers.cloudflare.com/dns/proxy-status/)可能超过 5 分钟。

1. Worker 只读 `LIVE_ORIGIN`，模板已填现役公开回源地址。部署沿用已登录的 Wrangler，或由授权环境提供 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。凭据不写进模板，也不传给 Worker。
2. 核对原记录仍为直达 EdgeOne 的仅 DNS 别名，保留其目标和有效期。把区域编号、原记录、授权请求头分别留在本次 PowerShell 会话的 `$ZoneId`、`$Before`、`$Headers` 中。确认无冲突路由，执行 `npx wrangler deploy --config edge/cloudflare/wrangler.toml`，核对 [路由](https://developers.cloudflare.com/workers/configuration/routing/routes/) `live.wly0829.cn/*` 并只为该记录打开代理。保留 EdgeOne 原服务。
3. 回读访客首页、已配对设备的实况、跨域预检和旧读口。若需恢复原来的仅 DNS 解析，用下面一条[更新记录命令](https://developers.cloudflare.com/api/dns/records/methods/edit/)。代理关闭后新解析绕过 Worker，旧平台若仍在限流，原故障也会回来。

```powershell
Invoke-RestMethod -Method Patch -Uri "https://api.cloudflare.com/client/v4/zones/$ZoneId/dns_records/$($Before.id)" -Headers $Headers -ContentType 'application/json' -Body (@{proxied=$false;ttl=$Before.ttl} | ConvertTo-Json -Compress)
```
