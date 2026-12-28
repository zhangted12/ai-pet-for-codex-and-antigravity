<div align="center">

<img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/assets/icons/tray-both.png" alt="AI Pet Logo" width="76" height="76" />

# AI Pet for Codex & Antigravity · Windows 桌面宠物

**一款集实时 AI 额度看板、互动养成、AI 视觉对话、番茄专注、摸鱼游戏与 Agent 实时联动于一体的 Windows 原生桌面伴侣**

[English](./README.md) · **简体中文** · [📦 下载最新版 (.exe)](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases/latest) · [🐧 Linux GNOME 版 (`main`)](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main)

[![Electron](https://img.shields.io/badge/Electron-38.8-47848F?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Zero Runtime Deps](https://img.shields.io/badge/Runtime%20Deps-0-blueviolet?style=flat-square)](#)
[![Tests](https://img.shields.io/badge/Unit%20Tests-53%20Passing-2ea44f?style=flat-square)](#4-本地开发运行与测试)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=flat-square&logo=windows&logoColor=white)](#5-打包-windows-安装包与绿色便携版)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](#)

<br />

<img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/docs/images/demo-action-hub.jpg" alt="AI Pet 实机界面：双宠独立换肤、头饰与环形功能轮盘" width="100%" />

</div>

---

> **多平台分支说明**
> - **Windows（Electron 38 原生桌面版，支持单 GPT / 单 Gemini / 双宠完整版）**：当前分支（`windows`）
> - **Linux（GNOME Shell Wayland 扩展版）**：请切换到 [`main` 分支](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main)（共享核心已同步在 `packages/linux-gnome/`）

基于 **Electron 38 + 纯 Node.js ESM（零运行时第三方依赖，无需安装 Python）** 构建，支持从同一份代码一键打包为 **单 GPT 版**、**单 Gemini 版** 与 **双宠完整版** 三种独立发行包，普通用户下载安装包或绿色便携版即可开箱即用。

---

## ✨ 桌宠角色一览

| 角色 | 对应引擎 | 性格与特色 |
| --- | --- | --- |
| 🐉 **龙娘** | Codex / GPT | 傲娇护短的银发小龙娘，自带龙翼与尾巴骨骼动画，双击摸头会触发害羞台词与双宠吃醋小剧场 |
| 🐱 **猫娘** | Antigravity / Gemini | 活泼粘人的紫发反重力猫娘，实时同步 5 小时 + 周配额，支持 5 套独立皮肤与 8 款贴合头饰 |
| 🦊 **狐娘** · 🦉 **鸮灵** · 🐕 **柴犬** | Claude Code / Cursor / Copilot | 插件化注册表内置 SVG 伴侣，可在「偏好设置 → 引擎与 CLI」随时一键启用 |

---

## 🚀 实机界面与核心功能

<div align="center">

<table>
  <tr>
    <th width="50%" align="center">📊 实时额度悬浮卡与双宠监控面板</th>
    <th width="50%" align="center">🎨 皮肤工坊（支持按桌宠独立换肤）</th>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/docs/images/demo-quota-card.jpg" alt="实时额度悬浮卡与监控面板实机截图" width="100%" /></td>
    <td width="50%" align="center"><img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/docs/images/demo-skins-settings.jpg" alt="皮肤工坊独立换肤实机截图" width="100%" /></td>
  </tr>
</table>

</div>

<br />

| 模块 | 亮点说明 |
| --- | --- |
| 📊 **实时多源额度看板** | 支持 **Codex / Antigravity (Gemini) / Claude Code / Cursor / GitHub Copilot** 5 大引擎；内置 CLI 自动探测（支持 Microsoft Store 版 Codex 与本机 Antigravity Tools 缓存自动同步）、5 小时 + 周配额进度条、消耗速率（Burn-Rate）预估及原生桌面恢复通知。 |
| 🎡 **悬浮环形功能轮盘（Action Hub）** | 单击桌宠弹出不遮挡视线的环形快捷轮盘与 **8 标签功能抽屉**，即使背后运行全屏游戏/应用也可稳定点击与一键关闭。 |
| 💕 **RPG 互动养成 & 衣橱音效** | 摸头、喂食、打工赚金币、经验升级、7 日连续签到、**16 项成就徽章**、**8 款可穿戴 SVG 头饰**（皇冠、电竞耳机、赛博墨镜、学士帽、蝴蝶结、巫师帽、樱花、光环），附带 Web Audio 交互音效 + 5 种白噪音专注音景 + 语音播报。 |
| 💬 **AI 对话 & 截屏视觉问答** | 内置离线人设陪聊，也可配置任意 OpenAI 兼容 API / 本地 Ollama，支持**一键截屏直接向桌宠提问**。 |
| 🍅 **效率百宝箱 & 摸鱼游戏** | 快捷启动常用 AI 网页与自动探测的本机桌面软件、番茄专注 + 护眼久坐提醒 + 整点报时、桌面便签/待办清单、CPU/内存监控 + 剪贴板历史，以及内置 **`2048` / 猜拳 / `Bongo` 打字节拍** 三合一小游戏。 |
| ⚡ **全局 Spotlight 指令栏** | 按 `Ctrl+Alt+Space` 随时呼出，支持快速触发桌宠动作、切换皮肤与安全公式计算。 |
| 🎨 **5 套独立换肤 & 5 种活动范围** | 内置 **经典学院 / 赛博霓虹 / 像素工坊 / 樱花幻梦 / 黑曜鎏金** 5 套主题，支持**按桌宠分别换肤**与社区自定义皮肤包；默认仅在**底部任务栏附近**活动，可在设置中自由切换右下角 / 左下角 / 屏幕下半区 / 全屏。 |
| 🤖 **实时 Agent 联动 Hook 服务** | 内置 `http://127.0.0.1:17823/event` 本地监听与可视化诊断面板，编码 Agent 思考、写代码、跑测试、等待权限审批时，桌宠实时展现工作动效与提醒气泡。 |

---

## 1. 三个发行版本说明

可直接前往 [**GitHub Releases**](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases/latest) 下载对应版本的 **NSIS 安装包（`*-setup.exe`）** 或 **免安装绿色便携版（`*-portable.exe`）**（终端用户无需安装 Node.js 或 Python）：

| 版本 | Flavor ID | 产品名称 | 可执行文件名 | 包含桌宠与额度源 | 本地缓存/配置目录 |
| --- | --- | --- | --- | --- | --- |
| **双宠完整版（推荐）** | `both` | `AI Pet` | `ai-pet.exe` | 龙娘 + 猫娘（Codex + Antigravity） | `%LOCALAPPDATA%\ai-pet` |
| **单 GPT 版** | `gpt` | `AI Pet (GPT)` | `ai-pet-gpt.exe` | 仅龙娘（Codex / GPT） | `%LOCALAPPDATA%\ai-pet-gpt` |
| **单 Gemini 版** | `gemini` | `AI Pet (Gemini)` | `ai-pet-gemini.exe` | 仅猫娘（Antigravity / Gemini） | `%LOCALAPPDATA%\ai-pet-gemini` |

版本隔离特性：
- 打包时会自动裁掉未启用角色的贴图资产（例如 `gpt` 版不包含 `assets/antigravity/`，`gemini` 版不包含 `assets/codex/`）。
- 三个版本拥有独立的 `appId`、图标、单实例锁、缓存目录与开机自启注册项，**单 GPT 版与单 Gemini 版甚至可以同时运行而不冲突**。

---

## 2. 额度源配置（可选）

> 即使暂未安装任何 CLI，桌宠仍可正常启动并畅玩全部养成、聊天、番茄钟、小游戏与快捷启动功能；配置好额度源后即可自动显示实时 5 小时 / 每周配额。

### A. Codex（龙娘 · GPT）
支持以下任意一种方式（会自动探测，无需手动配置路径）：
- 安装官方 Windows 商店版 Codex 客户端（自动识别 `WindowsApps` 内置 `codex.exe`）；
- 或安装 Codex CLI 并登录：
  ```powershell
  npm install -g @openai/codex
  codex login
  ```
- 如安装了自定义路径，可在「偏好设置 → 引擎与 CLI」中填写路径或设置环境变量 `CODEX_BIN`。

### B. Antigravity / Gemini（猫娘）
支持以下任意一种方式：
- 安装并登录 **Antigravity CLI（`agy`）**：
  ```powershell
  irm https://antigravity.google/cli/install.ps1 | iex
  agy
  ```
- 或使用本机 **Antigravity Tools** 登录账号（AI Pet 会自动读取非敏感的本地配额缓存字段，无需额外配置，且不读取任何 OAuth Token / 密钥）。
- 如需自定义路径，可在「偏好设置 → 引擎与 CLI」配置或设置环境变量 `AGY_BIN`。

---

## 3. 源码克隆与安装依赖

需要 **Node.js 22 LTS 及以上版本**（无需安装 Python）：

```powershell
git clone -b windows --single-branch https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
cd ai-pet-for-codex-and-antigravity

npm install
```

---

## 4. 本地开发运行与测试

```powershell
# 启动双宠完整版
npm run dev:both

# 启动单 GPT 版 / 单 Gemini 版
npm run dev:gpt
npm run dev:gemini

# 运行全量自动化单元测试（53 项内置 node:test 测试）
npm test
```

> 💡 **静默后台启动**：Windows 用户可直接双击项目根目录的 `Launch-AI-Pet.vbs`，无黑框终端直接在后台常驻运行双宠版。

---

## 5. 打包 Windows 安装包与绿色便携版

```powershell
# 单独打包某个版本（生成 NSIS 安装包 + 免安装绿色便携版）
npm run build:both
npm run build:gpt
npm run build:gemini

# 一次性打包全部三个版本
npm run build:all

# 仅生成未压缩目录版（本地快速验证）
npm run build:both -- --dir
```

构建产物默认输出至 `dist/<flavor>/`：
- `dist/both/ai-pet-1.1.0-win-x64-setup.exe` / `ai-pet-1.1.0-win-x64-portable.exe`
- `dist/gpt/ai-pet-gpt-1.1.0-win-x64-setup.exe` / `ai-pet-gpt-1.1.0-win-x64-portable.exe`
- `dist/gemini/ai-pet-gemini-1.1.0-win-x64-setup.exe` / `ai-pet-gemini-1.1.0-win-x64-portable.exe`

---

## 6. 桌宠交互与快捷键

- **悬停桌宠**：弹出对应角色的实时额度卡片（5 小时窗口、周配额、消耗速率预估与重置倒计时）。
- **左键单击桌宠**：弹出环形**功能轮盘（Action Hub）**，一键进入 8 大功能抽屉；再次点击桌宠或点击轮盘中心空白/右键即可关闭。
- **左键双击桌宠**：摸头互动（触发台词、爱心粒子与开心动画；双宠模式下连摸同一只还会触发另一只吃醋与哄好小剧场）。
- **左键独立拖拽**：每只桌宠可独立拖动并分别记忆位置，松手自动贴合当前选定的活动范围（默认仅在底部任务栏附近活动）。
- **全局快捷键**：
  - `Ctrl + Alt + Space`：呼出 / 关闭 **Spotlight 指令栏**
  - `Ctrl + Alt + P`：开关 **功能轮盘**
  - `Ctrl + Alt + M`：打开 **AI 对话抽屉**
- **系统托盘**：左键切换配额详情面板；右键调整大小、隐藏/显示、刷新额度、切换预览状态、打开偏好设置与开机自启（支持绿色便携版与安装版）。
- **零打扰穿透**：透明覆盖层默认运行在 `WS_EX_NOACTIVATE` 非抢焦模式，点击桌宠不抢编辑器或游戏焦点，空白区域完全鼠标穿透。

---

## 7. 数据目录与常见问题

每个版本的数据隔离存放在 `%LOCALAPPDATA%\ai-pet[-gpt|-gemini]\` 下（包含 `quota.json`、`resets.json`、`ui-state.json`、`history.jsonl`、`rpg-state.json`、`achievements.json`、`notes.json` 等）。

1. **提示找不到 `codex` 或 `agy` CLI**：打开 **偏好设置 → 引擎与 CLI** 点击「自动探测全部 CLI」，或直接填写可执行文件完整路径。
2. **国内网络 `npm install` 下载 Electron 较慢**：可先在 PowerShell 中设置镜像再安装：
   ```powershell
   $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
   npm install --registry=https://registry.npmmirror.com
   ```
3. **运行测试提示 Node 版本过低**：请升级至 Node.js 22+（`winget install OpenJS.NodeJS.LTS`）。
