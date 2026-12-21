# 系统架构

[项目首页](../README.md) · [开发指南](development.md) · [数据存储](data-storage.md)

番茄空间把计时、阅读和三维渲染放在浏览器中。生产构建将页面导出到 `out/`，Cloudflare Pages 分发静态文件。[路由配置](../public/_routes.json) 只让账号与 AI 两条路径进入 Pages Functions。

## 页面与共享状态

[根布局](../app/layout.tsx) 在路由外层挂载 StudyProvider 和 CompanionProvider。前者管理计时、任务和环境音，后者让学习浮窗跨页面保留临时对话。账号恢复后，业务数据按当前分区读取。

| 入口 | 职责 |
| --- | --- |
| [首页](../app/page.tsx) · `/` | 专注计时与今日任务 |
| [公共导航](../app/space-header.tsx) | 使用原生 dialog 打开计划、阅读、足迹和个人主页。切换面板会重新挂载内容，未保存的草稿可能丢失 |
| [灯屿](../app/island/Island.tsx) · `/island` | 正式岛屿和签到交互。公开的 `/island/demo` 使用内存点灯数据 |
| [PDF Worker](../app/pdf-worker.mjs/route.ts) · `/pdf-worker.mjs` | 构建时生成 PDF.js Worker 资源 |

## 一次专注如何进入足迹

1. [学习状态](../app/study-state.ts) 在开始时记录任务、计划关联和截止时间。每次校准用截止时间减当前时间，暂停时保留剩余秒数及不足一秒的偏移。
2. 完整结束时增加轮数，每第四轮进入长休息。提前保存或切换任务时只结算实际投入的整秒。放弃本轮不记入足迹。
3. [共享状态](../app/study.tsx) 将结算事件交给 [recordChanges](../app/footprint-state.ts)。事件按结束时间去重，跨午夜的专注归入结束当天。快照不保留瞬时结算事件。
4. 计划步骤和今日任务共享 ID。改名、勾选同步更新，移出今日保留计划进度。删除计划后，已加入今日的任务独立保留。换日移除今日已完成项。

学习日按设备本地日期计算。有专注、完成任务或阅读事件即算学习日。单独签到、来访或写复盘不会增加学习日。阅读事件记录进度，无法据此推算阅读时长。

## 阅读与三维场景

[书架](../app/books.ts) 将文件与书籍元数据分开存储。[阅读器](../app/reader.tsx) 使用 PDF.js 加载 PDF，扫描件可添加书签，当前没有 OCR。EPUB 通过 fflate 解包并提取章节文字，不保留原版式及插图。TXT 和 Markdown 可编辑后保存。[批注组件](../app/annotations.tsx) 支持选段、笔记和原文定位。

[岛屿界面](../app/island/Island.tsx) 按需加载 [Three.js 场景](../app/island/scene.ts)。React 管理面板与交互，场景模块管理相机、渲染循环和资源释放。切季更新地景与光照，保留镜头、灯和渡船。[日期逻辑](../app/island/calendar.ts) 分别计算来访、手动签到、自然月满勤和累计点灯奖励。

## 小屿的请求与回复

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant F as Pages Function
    participant D as PostgreSQL
    participant M as Workers AI
    B->>F: POST /api/ai，问题、场景及有限历史
    F->>F: 校验来源、内容和输入预算
    F->>D: 原子预留当日额度
    alt 额度不足
        D-->>F: 个人或全站受限
        F-->>B: HTTP 429
    else 预留成功
        D-->>F: 剩余次数
        F->>M: 请求流式推理
        M-->>F: 正文增量
        F-->>B: SSE 与剩余次数响应头
    end
```

- [对话界面](../app/xiaoyu.tsx) 分别维护学习、计划和阅读会话。摘要或选段先进入可编辑输入框，用户发送后才调用模型。
- [AI 接口](../functions/api/ai.js) 固定模型和提示词。输入框上限为 1000 个 JavaScript 字符单位，最近至多三轮有效历史按 UTF-8 字节预算裁剪。客户端请求超时为 60 秒。
- [流解析器](../app/xiaoyu-stream.mjs) 用 TextDecoderStream 处理跨字节文本，按 SSE 行提取正文并分批显示。减少动态效果时直接显示增量。[Markdown 渲染器](../app/xiaoyu-answer.mjs) 禁用原始 HTML 和远程图片。用户上翻时暂停跟随，停止生成后保留已显示的内容。
- [计划编辑器](../app/plan-editor.tsx) 允许从列表回复中最多提取八项。用户挑选和修改后，过滤空白、重复及超过 80 字符的任务，仅追加至草稿。点击保存后才更新计划。普通列表也可能被识别，本地示例未分析真实计划。

账号与同步通过 [生产账号接口](../functions/api/account.js) 访问 Supabase Auth 和 PostgreSQL RPC。[本机代理](../pages/api/account.js) 仅用于普通 Next 模式。密钥、开关及限额见[部署指南](deployment.md)。
