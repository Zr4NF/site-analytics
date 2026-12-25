# Site Analytics

无需点击确认的匿名聚合访问统计。GitHub Pages 只提供一个 index.html，使用 ?admin=1 参数切换管理视图；Cloudflare Workers + D1 提供服务端统计。

- 统计后端未配置时，公开页面不会发送统计请求；管理界面不会展示假数据。
- 启用后，访问页面自动计入 PV；会话数仅为 UV 的粗略估计。
- 不读取或保存访客 IP、浏览历史、设备指纹或持久身份标识。仅保存按日聚合的计数。
- 管理数据需要服务端管理令牌。令牌不得写到本仓库，也不会保存到浏览器持久存储。
- 聚合数据保留 30 天。

## 部署

1. 在自己的 Cloudflare 账号创建 D1 数据库，执行 `worker/schema.sql`。
2. 在 `worker/wrangler.toml` 中填入数据库 ID，检查允许的站点 Origin（不能包含路径）。
3. 从 worker 目录配置 Worker 的管理令牌 `ADMIN_TOKEN` 为高强度随机值，并部署。不要提交令牌。
4. 将部署后的 HTTPS Worker URL 写入 `docs/config.js` 的 API_BASE。
5. 打开发布页面即可自动计数；使用 `?admin=1` 在同一 HTML 页面中输入管理令牌，查询聚合数据。

PV 与会话数可能受浏览器拦截、重复标签页、机器人或伪造请求影响，不等于真实独立人数。
