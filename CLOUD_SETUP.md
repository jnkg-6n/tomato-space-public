# 番茄空间 · 邀请制账号启用清单

## 本地体验

在项目根目录运行以下 PowerShell 命令。测试服务只监听本机，使用内存 PostgreSQL 和模拟的 Auth 接口。重启后会生成新的管理员邀请码，旧数据失效。只用测试密码。

```powershell
$env:CF_PAGES = '1'
npm run verify
if ($LASTEXITCODE -eq 0) { node tests/preview.mjs 3151 }
```

用独立浏览器打开 http://127.0.0.1:3151 ，点击头像 → 账号与同步 → 注册，输入终端显示的临时邀请码。保存一次性恢复码。进入「头像 → 账号与同步 → 站点管理」，生成普通邀请码，用另一浏览器注册普通用户。测试环境和正式环境互不相通。

## 正式启用前

1. 先导出并妥善保存原站的游客备份。使用单独的 Supabase Free 项目，不要在已有其他用户的 Auth 项目上运行脚本。确认组织套餐是 Free。保持 Email 密码认证开启，在 Auth 配置里关闭公开注册、匿名登录和其他登录提供商。无需配置发信服务。账号使用内部随机邮箱标识，前端仅需用户名、密码和邀请码。密码交由 Supabase Auth 验证。
2. 通过项目的 SQL Editor 依次执行 [001_accounts.sql](supabase/migrations/001_accounts.sql) 、[002_auth_order.sql](supabase/migrations/002_auth_order.sql) 和 [003_visits.sql](supabase/migrations/003_visits.sql) 各一次，安装私有表、Auth 触发器和服务端专用 RPC。脚本会限制该项目所有新账号的创建，Supabase 控制台直接创建普通用户也会受限。先在测试项目核对实际 Auth 创建、密码更新和并发注册流程，模拟接口不能代替正式验收。
3. 在私有 SQL Editor 运行 [first-owner.sql](supabase/first-owner.sql)，安全保存返回的 7 天有效管理员邀请码。该脚本仅在没有管理员时发码，重跑会废止先前未使用的管理员码。不要发给朋友，不要写入源码、日志或截图。普通账号无法自行提权。
4. 在 Cloudflare Pages 项目生产环境配置下表的变量，预览环境不复用生产凭据。只在受控的生产分支运行可信代码。所有密钥均设为 Secret，不要使用 NEXT_PUBLIC_ 前缀，不要发到聊天中。确认 Workers 为 Free，检查账号内其他项目是否共享额度。使用当前 Pages Git 集成、构建命令 npm run verify、输出目录 out 和 Node 24。
5. 确认允许发布后再部署。正式站用管理员码注册，验证正常登录、找回密码后旧会话失效、一次性码不可重复使用、普通用户无管理权限、跨设备冲突、备份和退出登录。再分批邀请好友。

| Pages 生产环境配置 | 用途 |
| --- | --- |
| SUPABASE_URL | 项目 URL，使用 HTTPS，不带末尾斜杠 |
| SUPABASE_SECRET_KEY | 只给 Pages Function 使用的 sb_secret_ 密钥 |
| SITE_ORIGIN | https://tomato-space.pages.dev 或正式自定义域名的完整 origin，不含末尾斜杠 |
| CLOUD_ENABLED | 仅设为 true 时接受上述来源的云端请求。移除后重新部署可停用 |
| PAGES_READ_TOKEN | 可选，限定目标账号的 Pages Metadata Read 或 Pages Read 只读密钥 |
| PAGES_ACCOUNT_ID、PAGES_PROJECT | 可选，和只读密钥一起设置，用于管理页查询本月项目部署记录 |

## 小屿对话（可选，默认关闭）

1. 确认 Workers Free、[模型与免费额度](https://developers.cloudflare.com/workers-ai/platform/pricing/)和同账号其他项目用量。若要求付费、绑卡或升级，保持关闭。本地 Wrangler 使用真实 AI 绑定也会消耗额度。
2. 已完成 001 至 003 的项目只需执行一次 [004_ai.sql](supabase/migrations/004_ai.sql)。数据库只保存日期、账号 ID 或按日散列的游客 IP 和计数，首次成功预留时清理往日计数。仅 service_role 可调用预留函数。
3. 在 Pages 正式环境添加名为 `AI` 的 [Workers AI 绑定](https://developers.cloudflare.com/pages/functions/bindings/#workers-ai)，复用账号服务的 SITE_ORIGIN、CLOUD_ENABLED 和 Supabase 配置。确认后设置 `AI_ENABLED=true` 并重新部署。无需用户密钥。预览环境不绑定正式库。移除 AI_ENABLED 并重新部署可关闭，账号写入开关不控制 AI。
4. 用虚构问题测试流式输出、停止、重试和剩余次数，对照控制台实际消耗。默认模型 GLM-4.7-Flash。UTC 零点（北京时间早上 8 点）重置。游客按公网 IP，登录用户及管理员按各自账号，每日各 10 次。共享网络的游客共用额度，更换网络或切换身份可能另计。成功预留后即计次，包括中止、模型失败和重新生成。
5. 本站输入正文合计最多 4096 UTF-8 字节，输出上限 768 token。按每次预留 56 Neurons（含格式余量）、每日预算 8000 估算，每天最多 142 次。此为本站预算，无法反映其他项目消耗或价格变更。更换模型、调整上下文或输出长度时要一并重算 SQL 预算。额度不足或服务异常时显示本地示例，不切换付费服务。

## 访客、配额和费用

- 已执行前两项迁移的站点只需执行 003_visits.sql。新版在页面可见时通过 /api/account 匿名上报，每个浏览器每个 UTC 日成功后不再上报，含游客和登录用户。请求不带 Cookie 或账号，仅发送是否首访。浏览器只保存上次统计日期，尊重 DNT 和 GPC。站内数据库仅持久化每日汇总。清缓存、多设备、脚本和网络中断会影响估算，不适合计费或识别个人。每天最多记录 1 万次，超出后请求仍占用平台额度。关闭云端写入会暂停访客计数。账号活跃度根据最近使用账号服务的时间估算。
- 管理页的部署查询仅统计本项目 UTC 当月可查询的部署记录，含预览，最多查询 10 页。并非账号所有项目的实际计费构建次数。Cloudflare Pages Free 每月 500 次构建。只对 /api/account 和 /api/ai 启用 Functions，其他静态请求不计 Functions。Workers Free 共享每日 100,000 次请求额度。检查分支部署策略，不需要预览时可仅保留 main 的自动部署。
- 此仓库的 GitHub Actions 会在 push 和 pull_request 时另行运行。相同 ref 的重复任务自动取消。私有仓库请在 GitHub Billing & licensing → Budgets and alerts 核对 Actions 预算及 Stop usage 设置，查看用量。若不接受额外支出，不要开启付费用量。取消重复任务不能代替账单限制。
- Supabase Free 提供 500 MB 数据库与 5 GB 普通出站流量。应用默认最多 300 个账号，每个账号 800,000 字节同步数据，头像与个人资料计入该额度。这个数是注册上限，不是实测并发承诺。管理员可在 SQL Editor 执行 `update tomato.limits set seats=20 where id=1;` 缩小后续开放规模，不删除已有账号。
- 数据库估算占用达 400 MB 后暂停新增账号和学习记录写入。全站每月同步下行正文估算限制为 2 GB，每日受计数业务请求限制为 30,000 次，已登录管理员保留管理通道。管理页在 70%、85%、95% 提示。计数不包含所有鉴权、失败请求、日志、平台开销和第三方服务，也无法阻止对公开接口的无效流量。实际费用以提供商控制台为准。出现异常先暂停新增注册与写入，必要时关闭云功能并重新部署。
- 账号登录后按记录键增量上传，打开页面拉取变化。未同步时退出会提醒并保留本机缓存。旧版本冲突需先导出备份，再明确选择本机或云端版本，不自动合并。书籍原文、阅读批注与书签不上传。游客数据不会自动迁移，可在登录后从手动备份恢复，恢复会覆盖该账号现有数据。共用浏览器请分开配置，缓存没有本机加密。
- 账号会话有效期 14 天。用户名限 4–24 个英文字母、数字、下划线，忽略大小写。密码至少 10 位、最多 72 字节。注册、登录和恢复按来源 IP 摘要和用户名分别限制，每 10 分钟最多 12 次。恢复码只显示一次，每次重置轮换并使旧会话失效。不要把邀请码当作恢复码。

## 参考

[Pages 免费统计](https://developers.cloudflare.com/pages/how-to/web-analytics/) · [Pages 构建限制](https://developers.cloudflare.com/pages/platform/limits/) · [Functions 费用](https://developers.cloudflare.com/pages/functions/pricing/) · [部署查询权限](https://developers.cloudflare.com/api/pages/deployments/methods/list/) · [Supabase 套餐](https://supabase.com/pricing) · [Supabase 密钥](https://supabase.com/docs/guides/api/api-keys) · [GitHub 预算](https://docs.github.com/en/billing/how-tos/set-up-budgets)
