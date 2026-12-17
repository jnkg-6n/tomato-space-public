# 番茄空间

Next.js App Router、React、TypeScript 和 Three.js 实现的本地存储版学习站。当前包含专注计时、学习计划、今日任务、阅读摘录、环境音、灯屿签到和满勤庆典。

## 本地开发

使用 Node.js 24 和 npm。在项目根目录执行以下命令。

~~~sh
npm ci
npm run dev -- -H 127.0.0.1 -p 3130
~~~

- 首页位于 /，从顶部导航进入 /island。
- /island/demo 使用独立内存数据演示满勤，刷新重置。此路由公开可访问，已标记为不索引。
- 三维场景需要 WebGL 2。请用支持硬件加速的浏览器检查。

## 学习计划

从首页顶栏打开「计划」，新建计划并填写目标，添加子任务后可用上下箭头排序。保存后选择「加入今日」，任务名称和完成状态在两处同步。移出今日不会删除计划进度。删除计划或移除子任务时，已加入今日的条目会作为独立任务保留。跨日后，完成项退出今日列表，计划内仍保留完成状态。

## 听雨书斋

从首页「阅读」批量导入 PDF、EPUB、TXT、Markdown，也可以新建 Markdown 文档。书架支持搜索、收藏、删除和继续阅读。正文可调字号，PDF 和 EPUB 可跳页或切换章节。TXT 和 Markdown 可编辑，点击「保存」生效。

书架使用当前浏览器的 IndexedDB 数据库 tomato-reading，文件与阅读进度分开存储。旧版阅读摘录首次打开时复制为《阅读摘录》，保留原快照。删除该书后不会重复迁移。清理站点数据会移除书架，请另存重要资料。EPUB 只提取文字章节，不保留插图或原版式。Markdown 不加载外部图片或原始 HTML。PDF 使用本机提供的 PDF.js Worker 进行渲染。

选中正文可以高亮、划线、复制或写笔记。点击「笔记」中的摘录可以定位原文。书签记录页码或章节和滚动位置，适合没有文字层的扫描件。笔记与书签随书籍一起保存在当前浏览器，删除书籍也会删除关联批注。「问 AI」仅在本地预填选段，聊天为界面预览。

## 日常维护

| 命令 | 用途 |
| --- | --- |
| npm run format | Biome 格式化、整理导入并应用安全修复 |
| npm run lint | 检查代码规范，遇到警告或错误时失败 |
| npm run typecheck | 生成 Next.js 路由类型，运行严格类型检查 |
| npm test | 执行阅读、计时、数据兼容和签到测试 |
| npm run check | 依次执行规范、类型和单元测试 |
| npm run verify | 完成上述检查并构建生产版本 |

使用两空格缩进和 LF。保留 CSS 响应式覆盖的现有顺序。新增测试文件时同步更新 package.json 的 test 命令。依赖变动时一起提交 package-lock.json。GitHub Actions 配置位于 .github/workflows/verify.yml，推送或提出合并请求时运行检查。

### 代码入口

- app/study-state.ts 管理状态恢复、计时结算和跨日逻辑。app/study.tsx 负责浏览器存储、环境音与跨页面共享。
- app/page.tsx 管理首页交互。app/island/Island.tsx 负责小岛界面与按需加载。
- app/island/calendar.ts 管理日期和签到。scene.ts 负责三维生命周期与庆典，models.ts 提供建模工具，landscape、market、boardwalk、ferry 分别管理场景对象。

## 部署到 Cloudflare Pages

在 Cloudflare Pages 导入 GitHub 私有仓库，授权范围选择本仓库。生产分支选 `main`，构建命令填 `npm run verify`，输出目录填 `out`。在构建环境里设置 `NODE_VERSION=24`。Pages 自动提供 `CF_PAGES=1`，构建时会导出静态站点。

在 PowerShell 中可用 `$env:CF_PAGES="1"` 后执行 `npm run verify` 验证相同的构建。验证完成后用 `Remove-Item Env:CF_PAGES` 恢复默认的 Node.js 构建模式。

## 部署到 Node.js 服务

在独立的发布目录内安装并构建，避免改写正在运行的版本。构建阶段需要开发依赖。

~~~sh
npm ci
npm run verify
npm audit --omit=dev
npm run start -- -H 127.0.0.1 -p 3000
~~~

上述监听地址适用于同机反向代理。配置域名与 HTTPS，将请求转发到本机 3000 端口。容器平台若要求监听所有网卡，按平台要求设置主机和端口。托管平台可直接使用 Next.js 项目类型，安装命令 npm ci，构建命令 npm run verify。目前无必填环境变量。

发布后验证首页、静态资源、进入和退出小岛、计时连续性、刷新后任务恢复、签到日历及演示聚会。保留上一个可用构建，异常时切回上一版本并重启服务。

## 公开使用前的数据边界

任务、摘录和计时使用浏览器 localStorage 的 tomato-space-v1，签到使用 dengyu:YYYY-MM-DD。浏览器按协议、主机和端口区分存储。开发地址里的历史记录不会自动出现在正式域名下。清理站点数据会删除本地记录，共用浏览器配置的用户可看到同一份记录。多个标签页同时编辑学习数据时可能互相覆盖。

当前没有账号、服务端备份或跨设备同步。签到取设备本地日期，适合个人自律。若要提供账号隔离、云端恢复或有奖签到，应先实现相应服务端能力。首次访问会展示示例任务。正式开放前请确认示例内容、素材使用范围和数据保存说明。
