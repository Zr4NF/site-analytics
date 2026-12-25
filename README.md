# Site Analytics

隐私优先的网站访问统计。GitHub Pages 提供访客页面与管理界面；Cloudflare Workers + D1 提供可选的服务端聚合统计。

## 当前模式

- 未配置 Worker 时，公开页面不会发送统计请求；管理界面展示明确标识的演示数据。
- 启用后，访客明确同意才计入 PV；会话数仅为 UV 的近似值，并非实名人数。
- 只保存每日统计和粗粒度 IP 网段（IPv4 /16、IPv6 /32）；不保存完整 IP、单次访问时间、请求 URL 参数或持久访客标识。低于 5 次的网段不会在后台单独展示。
- 管理数据需要服务端管理令牌。令牌不得写到本仓库，也不会存到浏览器持久存储。
- 聚合数据保留 30 天。未启用服务端时没有真实访问数据。

## 部署

1. GitHub Settings → Pages → Deploy from a branch → main /docs。
2. 在自己的 Cloudflare 账号创建 D1 数据库，执行 `worker/schema.sql`。
3. 在 `worker/wrangler.toml` 中填入数据库 ID，检查允许的站点 Origin（不能包含路径）。
4. 从 worker 目录配置 Worker 的管理令牌 `ADMIN_TOKEN` 为高强度随机值，并部署。不要提交令牌。
5. 将部署后的 HTTPS Worker URL 写入 `docs/config.js` 的 API_BASE。
6. 在部署站点访客页自主选择同意统计后进行验证，再在 admin.html 输入管理令牌查询。

统计端点只接受明确同意的事件。PV 与会话数可能受拒绝统计、浏览器拦截、重复打开标签页，以及机器人或伪造请求影响。它们不等于所有真实访客的人数。
