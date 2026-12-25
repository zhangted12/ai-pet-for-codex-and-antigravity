# AI Pet · Windows 桌面宠物（Electron 版）

本目录是 AI Pet 的原生 Windows 桌面版，基于 Electron + 纯 Node.js（ESM，零运行时第三方依赖，**无需安装 Python**）构建，支持一键分别打包为三种独立版本：**单 GPT 版**、**单 Gemini 版** 和 **双宠完整版**。

## 三个发行版本说明

| 版本 | Flavor ID | 产品名称 | 可执行文件名 | 包含桌宠与额度源 | 本地缓存/配置目录 |
| --- | --- | --- | --- | --- | --- |
| **单 GPT 版** | `gpt` | `AI Pet (GPT)` | `ai-pet-gpt.exe` | 仅龙娘（Codex / GPT） | `%LOCALAPPDATA%\ai-pet-gpt` |
| **单 Gemini 版** | `gemini` | `AI Pet (Gemini)` | `ai-pet-gemini.exe` | 仅猫娘（Antigravity / Gemini） | `%LOCALAPPDATA%\ai-pet-gemini` |
| **双宠完整版** | `both` | `AI Pet` | `ai-pet.exe` | 龙娘 + 猫娘（Codex + Antigravity） | `%LOCALAPPDATA%\ai-pet` |

版本隔离特性：
- 打包时会自动裁掉未启用角色的贴图资产（例如 `gpt` 版不包含 `assets/antigravity/`，`gemini` 版不包含 `assets/codex/`）。
- 三个版本拥有独立的 `appId`、图标、单实例锁、缓存目录与开机自启注册项，因此**单 GPT 版与单 Gemini 版甚至可以同时运行而不冲突**。
- 单宠版仅轮询对应的 CLI 额度与公开重置公告源，互动逻辑与托盘预览菜单均自动适配单宠模式。

## Windows 环境准备

1. **Node.js 22+**（开发与打包阶段需要，内置 `fetch` 与 `node:test`；打包后的安装包/绿色版自带运行环境，用户端无需安装 Node.js 或 Python）。
2. **无需 Python**：Linux 版的 Python 采集守护进程已完全移植为内置 Node.js 模块。
3. **登录对应的 AI CLI**（按所选版本准备）：
   - **GPT / Codex**：安装并登录 `codex` CLI（ChatGPT 账号），支持通过环境变量 `CODEX_BIN` 指定自定义可执行文件路径。
   - **Gemini / Antigravity**：安装并登录 `agy` CLI（Antigravity CLI 1.5.22+），支持通过环境变量 `AGY_BIN` 指定自定义可执行文件路径。
   - 若对应 CLI 尚未安装或未登录，桌宠仍可正常启动，并会在额度卡片中显示未就绪提示。

## 安装依赖与同步资产

在 `windows/` 目录下执行：

```powershell
cd windows
npm install
npm run sync-assets
```

说明：
- `npm run sync-assets` 会从 `../extension/ai-pet@local/assets/` 同步 `rig.json` 与角色 PNG 帧到 `windows/assets/`，并用纯 Node.js 自动生成三套 Windows 托盘图标（`tray-*.png`）和多分辨率应用图标（`app-*.ico`，含 16/32/48/64/256px）。
- `dev:*` 与 `build:*` 脚本也会自动检查或同步资产，无需每次手动运行。

## 本地开发运行

以下命令均跨平台兼容（Windows PowerShell / CMD / Git Bash / Linux / macOS）：

```powershell
# 启动单 GPT 版
npm run dev:gpt

# 启动单 Gemini 版
npm run dev:gemini

# 启动双宠完整版
npm run dev:both
```

运行自动化单元测试：

```powershell
npm test
```

## 打包 Windows 安装包与绿色便携版

在 Windows 上运行 `electron-builder` 即可生成 **NSIS 安装程序（`*-setup.exe`）** 和 **单文件绿色便携版（`*-portable.exe`）**：

```powershell
# 单独打包某个版本
npm run build:gpt
npm run build:gemini
npm run build:both

# 一次性打包全部三个版本
npm run build:all
```

如果只需要生成未打包的解压目录版（便于快速本地验证，跳过压缩安装包耗时），可追加 `-- --dir`：

```powershell
npm run build:both -- --dir
```

### 构建产物目录

打包完成后，各版本产物会分别输出到独立子目录：

- **单 GPT 版**：`windows/dist/gpt/`
  - `ai-pet-gpt-1.0.0-win-x64-setup.exe`（NSIS 安装包，支持自定义安装路径、创建桌面与开始菜单快捷方式）
  - `ai-pet-gpt-1.0.0-win-x64-portable.exe`（免安装绿色版）
- **单 Gemini 版**：`windows/dist/gemini/`
  - `ai-pet-gemini-1.0.0-win-x64-setup.exe`
  - `ai-pet-gemini-1.0.0-win-x64-portable.exe`
- **双宠完整版**：`windows/dist/both/`
  - `ai-pet-1.0.0-win-x64-setup.exe`
  - `ai-pet-1.0.0-win-x64-portable.exe`

> 打包过程中脚本会自动在 `windows/` 下写入临时的 `flavor.json` 以锁定发行版本，并在构建结束后自动清理，保持开发目录整洁。

## 桌宠操作与交互

- **悬停桌宠**：弹出对应角色的实时额度卡片（五小时窗口、周额度及重置倒计时）。
- **右键点击桌宠**：固定/取消固定额度卡片。
- **左键点击桌宠**：摸头互动（触发台词与开心动画；双宠版中连续摸同一只还会触发另一只吃醋和哄好小剧场）。
- **中键点击桌宠**：立即触发一次小剧场（双宠版播放双人互动，单宠版播放单人小剧场）。
- **左键拖拽桌宠**：移动桌宠的“家”位置，靠近屏幕底部或左右边缘时自动吸附，位置会自动持久化。
- **空白区域穿透**：透明覆盖层仅在桌宠、卡片、气泡区域接收鼠标事件，其余桌面区域完全鼠标穿透，不影响正常工作。

## 系统托盘菜单

- **左键点击托盘图标**：快速打开/切换额度详情卡片。
- **悬停托盘图标**：实时显示当前额度摘要（如 `GPT 85%`、`Gemini 82%` 或 `GPT 85%  ·  Gemini 82%`）。
- **右键托盘菜单**：
  - 实时额度摘要与 **打开额度详情**
  - **隐藏 / 显示桌宠**
  - **漫步模式（Wander Mode）**：开启后桌宠会在任务栏上方自由漫步（高于底部则在“家”附近 320px 范围内活动），低额度时放慢脚步，归零时进入睡眠状态
  - **桌宠大小**：在 `64px` ～ `192px` 之间调整尺寸
  - **立即刷新（Refresh Now）**：主动触发一次额度与重置公告拉取
  - **自动小剧场（Auto Skit）** / **安静模式（Quiet Skit）** / **立即演小剧场（Play Skit）**
  - **预览状态**：快速预览正常、低额度、耗尽、异常与重置庆祝状态（按当前版本自动适配选项）
  - **开机自启动**：仅在打包后的 Windows 安装版中生效（通过 Windows 登录启动项注册）
  - **退出**

## 数据与缓存目录

每个版本将额度缓存、重置公告、手动确认记录和界面偏好保存在独立目录下（Windows 默认位于 `%LOCALAPPDATA%`）：

- 单 GPT 版：`%LOCALAPPDATA%\ai-pet-gpt\`
- 单 Gemini 版：`%LOCALAPPDATA%\ai-pet-gemini\`
- 双宠完整版：`%LOCALAPPDATA%\ai-pet\`

目录内的文件说明：
- `quota.json`：最近一次采集的额度快照（Schema v1，ISO 8601 UTC 时间戳）
- `resets.json`：每 5 分钟同步一次的公开重置公告缓存（仅供参考，不代表个人账号已重置）
- `manual-resets.json`：在额度卡片中手动点击“确认已重置”的记录（点击后庆祝 24 小时，不会修改账号实际额度）
- `ui-state.json`：桌宠位置、尺寸、漫步模式、小剧场开关等界面偏好
