<div align="center">

<img src="app/icon.svg" width="64" alt="">

# 番茄空间 · Tomato Space

在自然声中专注，和小屿一起安排学习，结束时去灯屿点一盏灯。

[打开番茄空间](https://tomato-space.pages.dev/) · [体验灯屿满勤庆典](https://tomato-space.pages.dev/island/demo) · [本地开发](docs/development.md) · [部署指南](docs/deployment.md)

</div>

[![听雨湖居专注首页，左侧为番茄计时器，右侧为今日任务](docs/screenshots/home.webp)](https://tomato-space.pages.dev/)

## 从一次专注开始

选一处喜欢的风景，打开雨声或海浪声。可以直接启动计时器，也可以在「计划」里写下目标，把其中一步加入今日任务。专注提前结束时，可以保存实际用时，完整轮数单独统计。

| 在哪里 | 可以做什么 |
| --- | --- |
| 专注首页 | 在湖居、雪山、竹亭和海湾之间切换。每个场景有三条独立录音，分别记住选择 |
| 学习计划 | 拆解目标、调整步骤顺序、查看累计投入。计划与今日任务同步名称和完成状态 |
| 听雨书斋 | 导入 PDF、EPUB、TXT 和 Markdown，续读、批注、收藏或选段提问 |
| 小屿 | 预览今日、近七天或当前计划摘要，编辑后发送。流式回复可随时停止，挑选任务后需手动保存计划 |
| 学习足迹 | 回看每日事件、完整轮数与 7 天或 30 天趋势，补写每日复盘 |
| 灯屿 | 在四季变化的三维小岛上亲手点灯，解锁纪念物，写信给未来的自己。需要 WebGL 2 |
| 个人主页 | 编辑头像与目标，用时间轴回顾学习记录和手写经历 |

游客可以直接开始学习。受邀用户登录后可跨设备同步计划、足迹和个人资料。**书架文件和批注留在当前浏览器**，换设备前请从「头像 → 数据管理」导出完整备份。详见[数据存储与迁移](docs/data-storage.md)。

## 界面预览

| 制定计划 · 将一首诗拆成三个学习步骤 | 听雨书斋 · 读原文，记下自己的理解 |
| :--- | :--- |
| [![计划编辑器与小屿侧栏](docs/screenshots/plans.webp)](docs/screenshots/plans.webp) | [![山居秋暝阅读笔记](docs/screenshots/reading.webp)](docs/screenshots/reading.webp) |
| **小屿 · 从学习记录开始对话** | **学习足迹 · 回顾一周的专注时间** |
| [![小屿学习浮窗与摘要入口](docs/screenshots/xiaoyu.webp)](docs/screenshots/xiaoyu.webp) | [![学习日历与七天专注趋势](docs/screenshots/footprints.webp)](docs/screenshots/footprints.webp) |

### 灯屿 · 一天一盏灯

[![春日灯屿的渡船与沿岸灯火，四月还差最后一盏灯](docs/screenshots/island.webp)](https://tomato-space.pages.dev/island/demo)

在[演示岛](https://tomato-space.pages.dev/island/demo)点亮最后一盏灯，体验满勤庆典。刷新即可重新体验。以上截图来自隔离环境，学习记录均为示例。

## 本地快速体验

准备 Node.js 24 和 npm。在仓库根目录使用 PowerShell 启动隔离环境，无需生产密钥。

```powershell
npm ci
if ($LASTEXITCODE -ne 0) { throw "依赖安装失败" }
$env:CF_PAGES = '1'
try {
  npm run verify
  if ($LASTEXITCODE -eq 0) { node tests/preview.mjs 3151 }
} finally {
  Remove-Item Env:CF_PAGES -ErrorAction SilentlyContinue
}
```

打开 [127.0.0.1:3151](http://127.0.0.1:3151)。账号使用内存数据库，AI 回复为本地示例。按 Ctrl+C 停止服务。

> [!WARNING]
> 普通 `npm run dev` 的账号接口会连接正式站。测试注册、同步、恢复和管理员操作请使用上面的隔离环境。

## 技术架构

```mermaid
flowchart LR
  Browser["Next.js · React"] --> Local["localStorage · IndexedDB"]
  Browser --> Account["/api/account"]
  Browser --> AI["/api/ai"]
  Account --> Cloud["Supabase Auth · PostgreSQL"]
  AI -->|预留额度| Cloud
  AI --> Model["Workers AI"]
  Model -->|流式回复| AI
  AI -->|SSE| Browser
```

| 层级 | 技术与代码入口 |
| --- | --- |
| 页面与交互 | [app/](app/) · Next.js 16 App Router、React 19、TypeScript、CSS、Lucide |
| 三维与阅读 | [灯屿](app/island/) · Three.js、WebGL 2 · [阅读器](app/reader.tsx) · PDF.js、fflate、React Markdown |
| 服务与数据 | [Pages Functions](functions/api/) · Workers AI、[Supabase 迁移](supabase/migrations/)、IndexedDB、idb |
| 构建与验证 | [测试](tests/) · Node Test Runner、PGlite、Biome、[GitHub Actions](.github/workflows/verify.yml)、Cloudflare Pages |

## 项目文档

- [系统架构](docs/architecture.md) — 从页面状态、计时结算到三维场景和 AI 数据流。
- [开发指南](docs/development.md) — 选择运行模式，调试、测试和构建项目。
- [部署指南](docs/deployment.md) — 配置 Pages、邀请制账号、数据库和可选 AI 服务。
- [数据存储与迁移](docs/data-storage.md) — 核对同步范围，处理冲突，导出与恢复备份。
