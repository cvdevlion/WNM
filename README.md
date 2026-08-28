# 汪凝眉

![汪凝眉小狗图标](public/icon/128.png)

一个开源、多语言、专注日常网页阅读的浏览器翻译扩展。

项目目前处于首版稳定化阶段，技术基线来自 Read Frog（陪读蛙）`v1.45.1`，但产品方向已经分叉：汪凝眉不建设语言学习系统或全场景内容平台，首先把网页翻译本身做得清晰、稳定、易用。

## 核心方向

- 原文、双语对照、仅译文三种阅读模式。
- 自动识别源语言，支持大多数常见目标语言。
- 成熟的网页 DOM 遍历、动态内容处理、缓存、重试和原文恢复能力。
- 用户自行配置 OpenAI-compatible、DeepSeek 等 AI 服务。
- 不提供项目方共享密钥、额度、账户或翻译代理。
- Chrome 与 Edge Manifest V3 优先。
- 默认不启用产品遥测。

首版不包含视频字幕、文本转语音、Notebase、学习记录、Google Drive、翻译中心、PDF、EPUB、OCR 或漫画翻译。

## 当前进度

- 已固定上游 `v1.45.1` 基线及同步策略。
- 已完成 Chrome 与 Edge 的正式构建验证。
- 已移除生产构建对 Google OAuth、PostHog 配置的强制要求。
- 安装后只打开扩展自身设置页，不访问上游引导网站。
- 已隐藏学习、字幕、语音、账户和社区等非核心入口。
- 已停止注册字幕、侧边栏、翻译中心等非核心入口；划词翻译和输入翻译已作为聚焦入口启用。
- 已移除 Cookie、身份认证、侧边栏和 offscreen 权限；仅为网页翻译保留右键菜单权限。
- 已完成第一版“聪明小狗 + 双页对话”原创图标。
- 已完成首版工具栏弹窗重构，采用温暖阅读工具风格。
- 已将“翻译开关 + 模式切换”收束为原文、对照、译文三态控件。
- 弹窗只展示网页翻译服务，可直接选择用户自己的翻译或 AI 提供商。
- 已使用真实 Edge MV3 构建验证三态切换：对照模式插入译文，恢复原文后译文节点归零。
- 已重构设置页信息架构，新增概览页，并把网页翻译、API 提供商、偏好设置设为主要路径。
- 设置页已统一为温暖纸张、深墨文字、橙色强调与深青侧栏的阅读工具视觉。
- API 页面只分配网页翻译服务，不再展示内置账户服务、字幕、划词、输入翻译和自定义学习动作。
- 已使用真实 Edge MV3 构建验证设置持久化：切换到“仅译文”后写入本地存储，刷新仍然生效。
- 已加入右键网页翻译入口，可在“翻译当前网页”和“显示原文”之间随页面状态自动切换。
- 已加入右键选中文本翻译入口，并为划词卡片提供复制译文、复制双语、朗读、切换语言与切换服务。
- 产品名称已定为「汪凝眉」（英文 Wang Ningmei）。

## 下一步

首版目标：用户能在 Chrome / Edge 开发者模式加载扩展，配置自己的翻译服务，在常见网页上稳定使用原文 / 对照 / 仅译文。

1. **冻结范围**  
   不再增加字幕、语音、账户、笔记、总结。划词卡片里不属于首版的能力（如朗读）一并收口。

2. **删除未启用模块**  
   字幕、TTS、侧栏、翻译中心、Notebase、Google Drive、PostHog 和官方 API 默认值目前只是没注册进构建，源码仍在。下一阶段要物理删除，并同步砍权限、依赖和测试。

3. **生产隔离核对**  
   确认生产包不再请求 `readfrog.app`、不再初始化分析、不再带入上游账户路径。

4. **真实网站回归**  
   用现有 `scripts/verify-*.mjs` 覆盖新闻、文档、论坛、GitHub 等站点，重点打磨双语排版、动态 DOM、Shadow DOM 和失败重试。

5. **发布准备**  
   自有 CHANGELOG、权限说明、Apache 署名、Chrome / Edge 安装包。GitHub Actions 只保留本仓库真正需要的工作流。

![汪凝眉弹窗的双语对照模式](assets/screenshots/popup-bilingual.png)

![汪凝眉设置页概览](assets/screenshots/options-home.png)

## 本地构建

仓库声明的开发版本为 Node 26.5.1 与 pnpm 11.18.2。依赖安装会把符合要求的 Node 放在项目依赖目录中，不要求修改浏览器用户的系统环境。

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm build:edge
```

构建输出：

- Chrome：`.output/chrome-mv3`
- Edge：`.output/edge-mv3`

在浏览器的扩展管理页开启开发者模式，选择“加载已解压的扩展”，再选择对应目录即可。

当前代码不需要 Python。若以后引入仅用于开发的 Python 工具，虚拟环境必须创建在项目根目录的 `.venv`，不得依赖本机全局 Python 包。

## 检查

```bash
pnpm lint
SKIP_FREE_API=true pnpm test:release
node scripts/verify-extension-ui.mjs
node scripts/verify-options-ui.mjs final
node scripts/verify-context-menu.mjs
node scripts/verify-selection-translation.mjs
```

`SKIP_FREE_API=true` 会跳过依赖在线服务的上游免费 API 测试，这是仓库已有约定。
发布回归使用单个 Vitest worker，避免大量 jsdom 与扩展后台测试并行时产生资源竞争和退出超时；日常开发仍可按受影响文件运行测试。
真实浏览器脚本复用本机 Edge，并在本地拦截翻译服务响应，不会消耗用户 API 额度。
设置页脚本还会通过真实控件切换翻译模式，读取扩展本地存储并在刷新后确认设置仍然生效。

## 文档

- [基线审计与实施顺序](AUDIT.md)
- [首版功能范围矩阵](FEATURE_MATRIX.md)
- [上游来源与同步策略](UPSTREAM.md)

## 上游与许可

本项目基于 [Read Frog](https://github.com/mengxi-ream/read-frog)，起始提交为 `de42e2dd950a2d0e31f5760de08fcd728c970ced`。

项目继续采用 Apache License 2.0。上游版权和许可信息必须保留；“汪凝眉”名称、图标和后续界面设计不代表 Read Frog 官方版本。
