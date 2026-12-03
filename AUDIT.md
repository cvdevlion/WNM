# 汪凝眉浏览器翻译扩展：基线审计

## 当前结论

本项目以 Read Frog（陪读蛙）的开源代码为技术基线，但产品方向不同：

- 聚焦日常网页翻译，不建设语言学习系统。
- 核心体验是原文、双语对照、仅译文三种阅读模式。
- 支持多语言，不限定中英双语。
- AI 翻译仅允许用户配置自己的服务，不提供项目方共享密钥、账户或额度。
- 第一阶段面向 Chrome 与 Edge，最终交付物是可安装的浏览器扩展。
- 项目保持开源，并保留上游许可和必要署名。

不建议一次性“搬完”现有功能。正确的实施方式是先保留成熟翻译内核，将无关功能从产品界面隐藏并解除外部服务耦合，确认核心稳定后再删除代码。

## 第一阶段实施快照

截至当前工作区版本：

- Chrome 与 Edge Manifest V3 均可正式构建，且不需要 Google OAuth 或 PostHog 环境变量。
- 活跃入口已收敛为 `background`、`host`、`selection`、`input-injector`、`options` 和 `popup`。
- Chrome/Edge 首版构建约 12.48 MB，其中包含已纳入首版的划词与输入框翻译入口。
- Manifest 已移除 `cookies`、`identity`、`offscreen` 和 `sidePanel` 权限；根据首版需求恢复最小化的 `contextMenus` 网页翻译权限。
- Manifest 注册网页、划词与输入框翻译内容脚本，不再注册字幕、侧栏、翻译中心和官方引导脚本。
- 默认遥测已经对所有浏览器关闭，设置页不再提供开启入口。
- Google Drive、账户、动态、社区、字幕、语音、学习动作等入口已从首版界面隐藏。
- 跨域 Provider 请求默认使用 `credentials: "omit"`，不会无意附带目标站点 Cookie。
- 产品名称、扩展描述、包名和浏览器图标已经完成第一轮替换。
- 已启用构建中不再包含 Read Frog 服务域名或 PostHog 代码；官方托管 AI 路径已被用户自配 Provider 要求替代。
- 已禁用上游电子书网页桥接，生产内容脚本不再打包上游站点域名或 Provider 图标。

这些变化属于“入口和运行时收敛”；未启用模块的源码、依赖和部分本地化文案仍待后续物理清理。

## 第二阶段深度重构与物理清理快照

已完成全链路 6 阶段重构优化（配置 Schema v95、Dexie DB v5、按需 i18n/AI SDK、MV3 生命周期与安全加固、核心模块解耦）：

- **物理清理与依赖瘦身**：删除 80+ 处死代码目录/文件（Edge TTS、TTS 播放、Notebase、Google Drive、better-auth、oRPC、学习引导、遥测分析、未用 UI 与上游 22.95 MB 遗留资源），内置轻量 ISO-639 语言定义替代 `@read-frog/definitions`，从 `package.json` 清除 20+ 冗余依赖并消除赞助徽章与上游 CI/Changeset 残留。
- **配置与数据库演进**：新增冻结快照迁移 `v094-to-v095`（移除 `tts`/`videoSubtitles`/`floatingButton`/`sideContent`/`betaExperience` 等死配置，保持旧备份导入兼容）；`AppDB` 升级至 v5（删除 `aiSegmentationCache` 与 `translationCache` 全文冗余索引，新增 5000 条容量上限）；本地化 YAML 由 621.5 KB 精简至 381.7 KB 且零上游品牌残留。
- **构建产物与运行时性能**：
  - 统一 4 套图标库至本地 `@tabler/icons-react`（零运行期外网 `api.iconify.design` 请求）；
  - 23 个 AI SDK 全部改为按 Provider 动态 `import()`，Options 测试连接迁移至 background RPC；
  - `defuddle/full` 替换为零依赖语义 DOM 提取器，宿主 Shadow DOM 样式拆分至 `host-ui.css`（~3 KB）；
  - 9 份语言包构建期转为 `locales/*.json` 按需加载，`_locales/*/messages.json` 仅保留扩展名与描述（1,112.8 KB → 1.78 KB，-99.8%）；
  - Chrome MV3 产物体积降至 **7.32 MiB（7.7 MB，-36.7%）**，`host.js` 降至 **1,264.2 KB（-54.3%）**，`selection.js` 降至 **1,040.1 KB（-57.9%）**，`background.js` 仅 **299.8 KB**。
- **MV3 稳定性与安全加固**：修复 `alarms.onAlarm` 异步注册竞态、`configPromise` 永久拒绝锁死、`proxy-fetch` 请求头/体日志泄露、Microsoft JWT 重复拉取（新增缓存+并发去重+401 单次刷新）、`deeplTranslate` 文本预处理遗漏、`translationOnly` 回退路径 `innerHTML` XSS（新增 `<template>` 清洗器）、`input-injector` `event.source` 校验、ShadowRoot 孤儿 `MutationObserver` 泄漏与 `PageTranslationManager.start()` 重入竞态；统一 `storageAdapter.watch` Zod 校验与 `patchLocalConfig` 串行写入队列。
- **核心模块解耦**：从 `page-translation.ts` 拆分出 `document-title-translator.ts`、`touch-gesture-controller.ts`、`retranslation-budget.ts`，从划词与后台队列拆分出 `selection-translate-runner.ts` 与 `webpage-summary-cache.ts`。
- **验证基线**：`tsc --noEmit` 0 错误、`oxlint --type-aware --type-check` 0 警告 0 错误、Chrome / Edge / Firefox MV3 构建及 `verify:manifest-permissions` 权限快照全部通过。

## 上游基线

| 项目       | 值                                         |
| ---------- | ------------------------------------------ |
| 上游仓库   | `https://github.com/mengxi-ream/read-frog` |
| 上游版本   | `v1.45.1`                                  |
| 上游提交   | `de42e2dd950a2d0e31f5760de08fcd728c970ced` |
| 本地分支   | `main`                                     |
| 上游远程名 | `upstream`                                 |
| 许可证     | Apache-2.0                                 |

## 开发环境与基线验证

- 系统 Node 没有被升级。
- 项目依赖安装后，在 `node_modules/.bin` 内提供了项目要求的 Node 26.5.1。
- 当前项目不依赖 Python；以后若确实引入 Python 工具，只能使用项目根目录下的 `.venv`。
- Chrome Manifest V3 构建已经成功，输出位于 `.output/chrome-mv3`，可作为未打包扩展加载。
- 当前构建体积约 19.43 MB，说明包含了较多非核心模块，后续有明显瘦身空间。

测试基线：

- 258 个测试文件中，253 个通过、4 个超时失败、1 个按上游说明跳过。
- 2487 个测试中，2479 个通过、4 个跳过。
- 4 个失败均为 5 秒超时，没有出现断言错误，分别涉及右键菜单、配置加密回退、划词工具栏和字幕翻译。
- 在线免费翻译 API 测试按仓库说明使用 `SKIP_FREE_API=true` 跳过。

这些结果记录为上游基线，后续每个阶段都应与此对比，避免把上游已有问题误判为改造回归。

第一阶段完整回归结果：258 个测试文件中 252 个通过、1 个跳过、5 个文件出现超时；2485 个用例中 2473 个通过、4 个跳过、8 个仅因默认 5 秒限制超时，没有断言失败。与本次 Provider/配置改动相关的超时用例在 15 秒限制下 14/14 通过；新修改的后台流和翻译队列用例 52/52 通过。

首版稳定化回归（2026-08-10）：使用 `SKIP_FREE_API=true`、单 worker 和 15 秒测试上限，272 个测试文件中 271 个通过、1 个按约定跳过；2563 个用例中 2559 个通过、4 个跳过，没有断言失败。Chrome 与 Edge MV3 构建均通过。真实 Edge 构建产物已验证网页三态切换、缓存恢复、动态 DOM、Shadow DOM、同源 iframe、悬浮控制、主题联动、Provider 首配、右键菜单、划词、输入框翻译和失败段落重试。划词入口现以启动时读取的配置直接初始化，避免页面刚加载时短暂使用默认 Provider。

## 架构概览

当前代码使用 WXT、React、TypeScript 和 Manifest V3。主要扩展入口包括：

- `background`：后台服务、菜单、配置同步、分析与认证等。
- `host.content`：网页正文扫描、翻译、DOM 注入和状态恢复，是本项目的核心。
- `popup`：浏览器工具栏弹窗。
- `options`：完整设置页，目前混合了翻译、学习、字幕、语音和社区功能。
- `selection.content`：划词翻译工具栏。
- `input-injector.content`：输入框翻译。
- `subtitles.content`：视频字幕翻译，首版不需要。
- `sidepanel`、`translation-hub`：侧边栏和翻译中心，首版不需要。

网页翻译内核位于 `src/utils/host/translate`，已经具备：

- DOM 文本遍历、过滤和分段。
- 批量翻译、缓存、重试和状态管理。
- 双语内容插入。
- 仅译文文本替换与原文快照恢复。
- 页面动态变化后的修复和重新翻译。
- 样式注入、站点规则和网页上下文。
- AI、Google、Microsoft、DeepL、DeepLX 等适配器。

这部分成熟度较高，是继续开发最有价值的基础。

## 需要解除的耦合

当前构建仍依赖或引用以下上游服务：

- `api.readfrog.app` 和 `www.readfrog.app`。
- Read Frog 账户认证及认证 Cookie。
- Google OAuth 与 Google Drive。
- PostHog 分析服务。
- Notebase/笔记库及服务端 API 合约。
- 上游帮助、博客、路线图、反馈和社区链接。

生产构建目前要求 Google Client ID 和 PostHog 配置。这与“本地优先、用户自带 API”的产品原则冲突，应在首轮改造中移除，而不是替换为汪凝眉自己的后台。

## 权限审计

上游 Manifest 当前包含：

- `storage`、`tabs`、`alarms`、`contextMenus`、`scripting`、`webNavigation`
- `cookies`、`identity`
- `offscreen`、`sidePanel`
- 全站点访问：`*://*/*`

网页翻译天然需要读取和修改用户选择的网页内容，但不代表所有上游权限都应保留。初步判断：

- `storage`、`scripting` 及必要的页面访问权限属于核心。
- `contextMenus` 已确认保留，只提供网页翻译／显示原文入口。
- `cookies`、`identity` 可随账户和 Google Drive 移除。
- `sidePanel` 可随翻译中心移除。
- `offscreen` 需要在删除语音、字幕等功能后重新核对。
- 全站点访问应继续评估“安装时授权”与“点击后按需授权”的体验和实现成本。

## 首版功能边界

详见 `FEATURE_MATRIX.md`。总体策略如下：

### 必须保留

- 原文、双语对照、仅译文模式。
- 自动识别源语言与多目标语言。
- 网页正文识别、动态页面处理和恢复原文。
- 用户自配 OpenAI-compatible、DeepSeek 等 AI 服务。
- API 密钥本地保存，并明确安全边界。
- 分段、并发、缓存、重试、错误提示和成本控制。
- 翻译样式、字体、颜色、间距及必要的站点规则。
- Chrome/Edge Manifest V3 支持。

### 已纳入首版的辅助入口

- 划词翻译，聚焦翻译、复制和必要的语言切换。
- 输入框翻译，默认关闭并排除敏感及代码编辑区域。
- 可关闭的页面悬浮控制，用于阅读模式切换、进度和失败重试。
- 精简右键菜单，页面状态始终对应一个直接操作。

### 首版隐藏，后续再决定

- 网页总结和上下文增强。

隐藏优先于立即删除，可以降低重构风险；但隐藏功能不能继续触发后台服务、申请无关权限或增加生产构建配置。

### 明确移除

- 视频字幕翻译。
- 文本转语音。
- 自定义 AI 学习动作。
- Notebase、笔记、学习记录和 Google Drive 同步。
- 用户账户、官方额度和项目方共享 AI。
- 翻译中心、学习路线图和上游社区入口。
- PostHog 或其他默认遥测。

## 实施顺序

1. 固化上游基线、许可证、构建和测试记录。
2. 让生产构建不再要求 Read Frog、Google OAuth 或 PostHog 配置。
3. 删除默认遥测、账户、云同步和笔记服务入口。
4. 缩减设置页导航，只展示首版范围内的能力。
5. 将产品名称替换为“汪凝眉”，建立统一的品牌常量和临时小狗图标。
6. 收敛 AI Provider 配置，保证没有项目方密钥或隐形代理。
7. 优化三种翻译模式的弹窗、页面悬浮控制与译文 UI。
8. 完善划词和输入框翻译的安全边界与关闭选项。
9. 逐项移除字幕、语音、学习等模块，并同步缩减权限和依赖。
10. 运行构建、单元测试和真实网站回归测试。
11. 打包 Chrome/Edge 首个可安装版本并补齐开源发布文档。

## 主要风险

- 上游功能间存在交叉依赖，直接删除目录可能破坏配置类型、导航和后台入口。
- AI 密钥保存在浏览器扩展本地并不等于绝对安全，需要在 UI 中如实说明。
- 部分“免费翻译接口”可能属于非官方接口，稳定性和使用条款需要单独审查。
- 网页翻译面对复杂 DOM、虚拟列表、Shadow DOM 和 CSP，必须使用真实网站回归集验证。
- 上游更新频繁，因此应保留清晰的同步策略，但不能让上游同步阻塞自身产品演进。
