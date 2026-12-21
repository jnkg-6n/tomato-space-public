# 本地开发与验证

[项目首页](../README.md) · [系统架构](architecture.md) · [部署指南](deployment.md)

使用 Node.js 24 和 npm。以下 PowerShell 命令均在仓库根目录执行。首次安装或锁文件变化时运行 `npm ci`。

## 选择运行模式

| 模式 | 账号与同步 | AI | 适用场景 |
| --- | --- | --- | --- |
| 隔离预览 | PGlite 内存库和模拟 Auth | 本地示例 | 注册、恢复、权限、冲突、交互验收 |
| 普通 Next.js | 本机代理连接正式站 | 本地示例 | 热更新、样式和游客界面调试 |
| Cloudflare Pages | 由部署环境配置 | 绑定启用后调用真实模型 | 已授权的线上验收 |

> [!WARNING]
> 普通 Next 模式下，登录、同步和管理操作可能改变真实数据。`/island/demo` 只隔离点灯演示，不能用来隔离整站账号。

### 隔离预览

```powershell
$env:CF_PAGES = '1'
try {
  npm run verify
  if ($LASTEXITCODE -eq 0) { node tests/preview.mjs 3151 }
} finally {
  Remove-Item Env:CF_PAGES -ErrorAction SilentlyContinue
}
```

1. 用独立浏览器配置打开 [隔离首页](http://127.0.0.1:3151)。从「头像 → 账号与同步」进入注册，输入终端显示的临时邀请码，只用测试密码。
2. 保存一次性恢复码。在「站点管理」生成普通邀请码，用另一浏览器配置注册普通用户，检查权限和同步。
3. 用 Ctrl+C 停止。重启会重建内存库并生成新的管理员码，浏览器缓存可能仍存在。

[预览服务](../tests/preview.mjs) 只模拟账号接口。AI 请求失败后会显示本地示例，真实模型格式和额度需另外验收。模拟流和数据库配额测试见 [cloud.test.mjs](../tests/cloud.test.mjs)。

### 普通 Next.js 开发

```powershell
Remove-Item Env:CF_PAGES -ErrorAction SilentlyContinue
npm run dev -- -H 127.0.0.1 -p 3130
```

打开 [本机首页](http://127.0.0.1:3130)。端口不同，浏览器存储和本机会话也不同。普通构建与静态导出共用 `.next`，切换模式前先停止原进程，再重新构建。

如需检查 Node.js 生产构建，清除 `CF_PAGES` 后运行 `npm run verify`，成功后执行 `npm run start -- -H 127.0.0.1 -p 3126`。静态导出使用隔离预览服务，不能用 `next start`。

## 开发约定

- 遵循 [AGENTS.md](../AGENTS.md)。修改 Next.js 相关代码前阅读本项目安装版本的 `node_modules/next/dist/docs/` 对应指南。
- UTF-8、LF、两空格缩进，使用 Biome 统一格式。保留 CSS 响应式覆盖顺序。依赖变化同步提交锁文件。
- 将纯业务逻辑、React 状态、存储和三维生命周期分开。新增测试文件需在 [package.json](../package.json) 的 test 脚本中登记。
- 不提交凭据、邀请码、恢复码、个人备份或本地测试数据。

| 命令 | 覆盖范围 |
| --- | --- |
| `npm run format` | 会改写文件，整理导入与格式 |
| `npm run lint` | Biome 静态检查，警告也视为失败 |
| `npm run typecheck` | Next.js 路由类型生成与 TypeScript 检查 |
| `npm test` | Node Test Runner，覆盖学习、阅读、备份、灯屿、账号和 AI |
| `npm run check` | 依次执行规范、类型和测试检查 |
| `npm run verify` | 完成 check 后执行生产构建 |

[GitHub Actions](../.github/workflows/verify.yml) 在 push 和 pull request 时运行普通 Node 构建。发布前另用上面的隔离预览命令验证 Pages 静态导出。

## 手动验收

- 新建计划，引用目标，挑选、改名并保存任务。加入今日后专注一分钟，提前保存，检查时长、完整轮数和刷新恢复。
- 切换背景和学习面板，检查计时连续性与声音偏好。检查键盘焦点、Esc、窄屏输入与滚动。
- 用测试文档验证续读、批注、选段预填和[完整备份恢复](data-storage.md)。
- 在支持 WebGL 2 的浏览器中打开[正式岛屿的本地版本](http://127.0.0.1:3151/island)，验证来访与点灯。用[演示岛](http://127.0.0.1:3151/island/demo) 检查满勤庆典。
