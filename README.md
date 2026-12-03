<div align="center">

<img src="public/icon/128.png" alt="汪凝眉" width="96" height="96" />

# 汪凝眉 · Wang Ningmei

**清简双语，从容阅览。**

一款开源、本地优先的多语言网页翻译浏览器扩展，专注于纯净的日常网页阅读体验。

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-176e69.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-245a55.svg)](#快速开始)
[![Browsers](https://img.shields.io/badge/Browser-Chrome%20%7C%20Edge%20%7C%20Firefox-3a747d.svg)](#快速开始)
[![TypeScript](https://img.shields.io/badge/TypeScript-React%2019-3178c6.svg)](#技术栈)

</div>

---

## 核心特性

- **三种阅读模式**：支持「原文 / 双语对照 / 仅显译文」一键切换，内置动态 DOM 追踪、局部失败重试、本地译文缓存与无痕恢复原文能力。
- **可定制网页悬浮窗**：页内提供磨砂玻璃质感悬浮控件，支持精巧 / 标准 / 舒展三档尺寸、朱砂印 / 青玉纹 / 极简文 / 汪凝眉四款徽标、不透明度调节，以及展开态与收起态一键关闭。
- **划词翻译 & 输入框三击转译**：划选文本即时浮现精巧翻译入口与可拖拽译文卡片；在常规网页输入框内连按三下空格，即可将整段内容转译为目标语言（自动豁免密码、验证码、支付与代码编辑器）。
- **悬停译段与站点策略**：支持指针悬停/长按单段译制，支持按站点或源语种配置自动翻译、豁免站点、短文本过滤、请求并发速率与合批策略。
- **多引擎与本地优先**：兼容 DeepSeek、OpenAI、Anthropic、Google Gemini、OpenAI-Compatible 自定义接口、Ollama 本地模型，以及 Microsoft / Google / DeepL 等传统引擎。所有 API 密钥仅存储于本地浏览器，无托管账号、无中转代理、无产品遥测。
- **四套深浅主题 & 中文排版**：内置「宣纸松烟 / 月白青玉 / 素简黑白 / 暮山暖陶」四套深浅双态主题，支持中文译文字体（黑体、宋体、楷体、仿宋、隶书）、色值与自定义 CSS 样式。

---

## 界面预览

<table>
  <tr>
    <td width="34%" align="center" valign="top">
      <img src="assets/screenshots/popup-bilingual.png" alt="工具栏弹窗" />
      <br />
      <sub>工具栏弹窗 · 语向与阅读模式控制</sub>
    </td>
    <td width="66%" align="center" valign="top">
      <img src="assets/screenshots/options-home.png" alt="设置概览页" />
      <br />
      <sub>设置概览 · 宣纸松烟（浅色）</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/screenshots/options-floating-studio.png" alt="悬浮窗外观定制工作台" />
      <br />
      <sub>网页悬浮窗外观定制工作台 · 月白青玉（深色）</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/screenshots/options-themes.png" alt="四套深浅主题体系" />
      <br />
      <sub>偏好设置 · 四套深浅主题预设与配置快照管理</sub>
    </td>
  </tr>
</table>

---

## 快速开始

### 环境要求

- [Node.js](https://nodejs.org/) `22.x`（`>=22.21.1 <23`）
- [pnpm](https://pnpm.io/) `11.x`

### 本地构建

```bash
git clone https://github.com/cvdevlion/WNM.git
cd WNM
pnpm install --frozen-lockfile

# 构建对应浏览器版本
pnpm build          # Chrome MV3  -> .output/chrome-mv3
pnpm build:edge     # Edge MV3    -> .output/edge-mv3
pnpm build:firefox  # Firefox MV3 -> .output/firefox-mv3

# 打包发布归档
pnpm zip:all
```

### 在浏览器中加载

- **Chrome / Edge**：打开 `chrome://extensions` 或 `edge://extensions`，开启右上角「开发者模式」，点击「加载已解压的扩展程序」，选择 `.output/chrome-mv3` 或 `.output/edge-mv3` 目录。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox`，点击「临时载入附加组件」，选择 `.output/firefox-mv3/manifest.json`。

加载完成后，在扩展设置页的 **API 提供商** 中配置你自己的翻译服务或本地模型（Ollama），即可直接体验。

---

## 隐私与权限

- **本地存储**：所有配置、API 密钥、译文缓存与历史快照均仅保存在当前浏览器的本地存储与 IndexedDB 中。
- **最小权限**：仅声明核心运行所需的最小 Manifest V3 权限（`storage`、`tabs`、`contextMenus`），不包含 Cookie、身份认证或遥测采集代码。
- **配置便携**：支持随时导出/导入 JSON 配置文件（可按需选择是否包含 API 密钥），并按小时自动保留历史配置快照。

---

## 开发与校验

```bash
# 本地热更新开发
pnpm dev          # Chrome
pnpm dev:edge     # Edge
pnpm dev:firefox  # Firefox

# 代码规范与类型检查
pnpm lint
pnpm fmt:check

# 自动化单元测试（跳过依赖外网的免费接口冒烟用例）
SKIP_FREE_API=true pnpm test:release

# 真实浏览器视觉与权限回归校验
pnpm verify:manifest-permissions
pnpm verify:theme-presets
pnpm verify:options-layout
```

---

## 技术栈

- **框架与构建**：[WXT](https://wxt.dev/) · Vite · TypeScript · Manifest V3
- **界面与交互**：React 19 · Tailwind CSS · Base UI · Jotai · CodeMirror
- **翻译与存储**：Vercel AI SDK · Dexie (IndexedDB) · i18next · Zod
- **工程质量**：Oxlint · Oxfmt · Vitest · Playwright

---

## 贡献与许可

欢迎提交 Issue 与 Pull Request，贡献规范请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)。

本项目基于 [GNU General Public License v3.0 (GPL-3.0)](LICENSE) 协议开源。
