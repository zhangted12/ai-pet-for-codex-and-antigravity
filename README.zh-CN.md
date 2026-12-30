# AI Pet for Codex & Antigravity · Windows 桌面宠物（Electron 版）

[English](./README.md) | **简体中文**

> **多平台分支说明**
> - **Windows 精简版（Electron，支持单 GPT / 单 Gemini / 双宠完整版）**：当前分支（`windows-simple`）
> - **Windows 完整版（合作者维护）**：[`windows` 分支](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/windows)
> - **Linux（GNOME Shell 50 Wayland 扩展版）**：[`main` 分支](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main)

这是 AI Pet 的原生 Windows 桌面版，基于 **Electron + 纯 Node.js（ESM，零运行时第三方依赖，无需安装 Python）** 构建，支持从同一份代码一键打包为三种独立版本：**单 GPT 版**、**单 Gemini 版** 和 **双宠完整版**。

---

## 快速上手（普通用户免配置源码）

1. **直接下载打包好的 `.exe`**：前往 [Releases 页面](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases)，找到标题带 **`windows-simple-v*`** 的版本：
   - **`*-setup.exe`**：安装版（自动创建桌面/开始菜单快捷方式，支持开机自启）。
   - **`*-portable.exe`**：免安装绿色版（下载即用，双击运行）。
   - 打包版已内置运行环境，**无需安装 Node.js、Python 或 Git**。
2. **安装并登录对应的 AI CLI**（见下方 [第 2.2 节](#22-安装并登录对应的-ai-cli)）：
   - GPT / Codex：执行 `codex login`
   - Gemini / Antigravity：执行 `agy` 完成登录
3. **双击启动桌宠**即可使用！

---

## 1. 三个发行版本说明

| 版本 | Flavor ID | 产品名称 | 可执行文件名 | 包含桌宠与额度源 | 本地缓存/配置目录 |
| --- | --- | --- | --- | --- | --- |
| **单 GPT 版** | `gpt` | `AI Pet (GPT)` | `ai-pet-gpt.exe` | 仅龙娘（Codex / GPT） | `%LOCALAPPDATA%\ai-pet-gpt` |
| **单 Gemini 版** | `gemini` | `AI Pet (Gemini)` | `ai-pet-gemini.exe` | 仅猫娘（Antigravity / Gemini） | `%LOCALAPPDATA%\ai-pet-gemini` |
| **双宠完整版** | `both` | `AI Pet` | `ai-pet.exe` | 龙娘 + 猫娘（Codex + Antigravity） | `%LOCALAPPDATA%\ai-pet` |

版本隔离特性：
- 打包时会自动裁掉未启用角色的贴图资产（例如 `gpt` 版不包含 `assets/antigravity/`，`gemini` 版不包含 `assets/codex/`）。
- 三个版本拥有独立的 `appId`、图标、单实例锁、缓存目录与开机自启注册项，因此**单 GPT 版与单 Gemini 版甚至可以同时运行而不冲突**。
- 单宠版仅轮询对应的 CLI 额度与公开重置公告源，互动逻辑与托盘预览菜单均自动适配单宠模式。

---

## 2. Windows 环境配置

### 2.1 安装 Node.js 22+（源码运行 / 打包需要）

- **无需安装 Python**：Linux 版的 Python 采集守护进程已完全移植为内置 Node.js 模块。
- **直接使用打包好的 `.exe` 安装包/绿色版**：内置运行环境，终端用户**不需要**安装 Node.js 或 Python，只需完成下方第 2.2 节的 CLI 安装与登录即可。
- **源码运行或自行打包**：需要 **Node.js 22 LTS 及以上版本**（内置 `fetch` 与 `node:test`）：
  - 使用 Windows `winget` 安装（推荐，在 PowerShell 中运行）：
    ```powershell
    winget install OpenJS.NodeJS.LTS
    ```
  - 或前往官网下载安装：https://nodejs.org/
  - 安装后**重新打开 PowerShell** 并验证版本：
    ```powershell
    node -v   # 需为 v22.0.0 或更高
    npm -v
    ```

### 2.2 安装并登录对应的 AI CLI

桌宠通过本地官方 CLI 读取实时额度，请根据你使用的版本安装并登录对应 CLI（若某 CLI 暂未安装或未登录，桌宠仍可正常启动，额度卡片会显示未就绪提示）：

#### A. 安装与登录 Codex CLI（用于单 GPT 版 / 双宠完整版）

在 PowerShell 中任选一种方式安装：

- **方式一：官方 PowerShell 一键安装脚本**
  ```powershell
  powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
  ```
- **方式二：通过 npm 全局安装**（适合已安装 Node.js 的用户）
  ```powershell
  npm install -g @openai/codex
  ```

安装后**重新打开 PowerShell**，验证安装并登录 ChatGPT 账号：

```powershell
codex --version
codex login          # 自动拉起浏览器使用 ChatGPT 账号登录
# 无浏览器环境可使用：codex login --device-auth
codex login status   # 确认登录状态正常
```

- 自定义路径（可选）：若 `codex` 不在系统 `PATH` 中，可设置 Windows 环境变量 `CODEX_BIN` 指向 `codex.exe` 或 `codex.cmd` 的完整路径。
- 官方文档：[Codex app-server 文档](https://learn.chatgpt.com/docs/app-server)

#### B. 安装与登录 Antigravity CLI（用于单 Gemini 版 / 双宠完整版，需 1.5.22+）

任选一种方式安装 `agy`：

- **PowerShell 安装（推荐）**：
  ```powershell
  irm https://antigravity.google/cli/install.ps1 | iex
  ```
- **命令提示符（CMD）安装**：
  ```cmd
  curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd
  ```

安装后**重新打开终端**，登录 Google 账号并验证额度查询：

```powershell
agy --version
agy                  # 首次运行按提示在浏览器完成 Google OAuth 登录（完成后输入 /exit 退出）
agy usage --json     # 验证能否正常返回 JSON 格式的额度信息
```

- 自定义路径（可选）：若 `agy` 不在系统 `PATH` 中，可设置 Windows 环境变量 `AGY_BIN` 指向 `agy.exe` 或 `agy.cmd` 的完整路径。
- 官方文档：[Antigravity usage 命令](https://antigravity.google/docs/cli/commands/usage/) · [Antigravity CLI 参考文档](https://antigravity.google/docs/cli/reference)

---

## 3. 克隆代码与安装依赖

在 PowerShell 中仅克隆 `windows-simple` 分支并安装依赖：

```powershell
git clone -b windows-simple --single-branch https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
cd ai-pet-for-codex-and-antigravity

npm install
```

说明：
- 仓库内已包含完整的 `assets/` 角色贴图与 Windows 图标（`tray-*.png` 与多分辨率 `app-*.ico`）。
- 如需重新生成图标（或在同时拥有 Linux 扩展源码时同步贴图），可运行 `npm run sync-assets`；`dev:*` 与 `build:*` 脚本也会自动检查资产。

---

## 4. 本地开发运行与测试

以下命令均跨平台兼容（Windows PowerShell / CMD / Git Bash / Linux / macOS）：

```powershell
# 启动单 GPT 版
npm run dev:gpt

# 启动单 Gemini 版
npm run dev:gemini

# 启动双宠完整版
npm run dev:both
```

运行自动化单元测试（内置 `node:test`，零第三方测试依赖）：

```powershell
npm test
```

---

## 5. 打包 Windows 安装包与绿色便携版

在 Windows 上运行以下命令，即可通过 `electron-builder` 生成 **NSIS 安装程序（`*-setup.exe`）** 和 **单文件绿色便携版（`*-portable.exe`）**：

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

- **单 GPT 版**：`dist/gpt/`
  - `ai-pet-gpt-1.0.0-win-x64-setup.exe`（NSIS 安装包，支持自定义安装路径、创建桌面与开始菜单快捷方式）
  - `ai-pet-gpt-1.0.0-win-x64-portable.exe`（免安装绿色版）
- **单 Gemini 版**：`dist/gemini/`
  - `ai-pet-gemini-1.0.0-win-x64-setup.exe`
  - `ai-pet-gemini-1.0.0-win-x64-portable.exe`
- **双宠完整版**：`dist/both/`
  - `ai-pet-1.0.0-win-x64-setup.exe`
  - `ai-pet-1.0.0-win-x64-portable.exe`

> 打包过程中脚本会自动写入临时的 `flavor.json` 以锁定发行版本，并在构建结束后自动清理，保持开发目录整洁。

---

## 6. 桌宠操作与系统托盘

### 桌宠交互
- **悬停桌宠**：弹出对应角色的实时额度卡片（五小时窗口、周额度及重置倒计时）。
- **右键点击桌宠**：固定/取消固定额度卡片。
- **左键点击桌宠**：摸头互动（触发台词与开心动画；双宠版中连续摸同一只还会触发另一只吃醋和哄好小剧场）。
- **中键点击桌宠**：立即触发一次小剧场（双宠版播放双人互动，单宠版播放单人小剧场）。
- **左键拖拽桌宠**：移动桌宠的“家”位置，靠近屏幕底部或左右边缘时自动吸附，位置会自动持久化。
- **空白区域穿透**：透明覆盖层仅在桌宠、卡片、气泡区域接收鼠标事件，其余桌面区域完全鼠标穿透，不影响正常工作。

### 系统托盘菜单
- **左键点击托盘图标**：快速打开/切换额度详情卡片。
- **悬停托盘图标**：实时显示当前额度摘要与重置信号指示点（如 `GPT 85%`、`Gemini 82%`、`GPT 85% 🔴  ·  Gemini 82% 🟡`）。
- **右键托盘菜单**：
  - 实时额度摘要与 **打开额度详情**
  - 各启用产品常驻的 **确认官方非定期重置** / **撤销手动重置标记** 快捷操作
  - **隐藏 / 显示桌宠**
  - **漫步模式（Wander Mode）**：开启后桌宠会在任务栏上方自由漫步（高于底部则在“家”附近 320px 范围内活动），低额度时放慢脚步，归零时进入睡眠状态
  - **桌宠大小**：在 `64px` ～ `192px` 之间调整尺寸
  - **立即刷新（Refresh Now）**：主动触发一次额度与重置公告拉取
  - **自动小剧场（Auto Skit）** / **安静模式（Quiet Skit）** / **立即演小剧场（Play Skit）**
  - **预览状态**：快速预览正常、低额度、耗尽、异常与重置庆祝状态（按当前版本自动适配选项）
  - **开机自启动**：仅在打包后的 Windows 安装版中生效（通过 Windows 登录启动项注册）
  - **退出**

---

## 7. 公开重置公告、手动确认与数据目录

### 公开重置公告与手动确认机制
- **红点（`🔴`）—— 24 小时内未处理的公共重置信号**：显示在托盘悬浮提示、托盘菜单摘要，以及额度详情面板中的红色高亮行（附可点击来源链接）。公共社区信号仅供参考，**绝不会自动触发庆祝状态**。
- **黄点（`🟡`）—— 未来 7 天官方计划重置预告**：显示在托盘悬浮提示、托盘菜单摘要，以及额度详情面板中的黄色倒计时/预告行。预告到期后**不会自动转为已庆祝状态**（到期后会转为最长 24 小时的未处理红点提醒）。
- **常驻手动确认与撤销按钮**：无论是否存在公共信号，当前版本启用的每个产品在**系统托盘菜单**与**额度详情面板**中均常驻确认按钮，可随时开始或续期 24 小时手动庆祝状态并消除当前红点提醒；点击 **撤销** 可取消当前手动庆祝，并恢复仍然有效的红点提醒。
- **只写独立记录文件**：确认与撤销操作仅修改对应数据目录下的 `manual-resets.json`，绝不会修改 `quota.json` 中的个人额度数据，也不会消耗或改变 Codex 重置卡。

### 本地数据目录（`%LOCALAPPDATA%`）

每个版本将额度缓存、重置公告、手动确认记录和界面偏好保存在 `%LOCALAPPDATA%` 下的独立目录中：

- 单 GPT 版：`%LOCALAPPDATA%\ai-pet-gpt\`
- 单 Gemini 版：`%LOCALAPPDATA%\ai-pet-gemini\`
- 双宠完整版：`%LOCALAPPDATA%\ai-pet\`

目录内文件说明：
- `quota.json`：最近一次采集的额度快照（Schema v1，ISO 8601 UTC 时间戳）
- `resets.json`：每 5 分钟同步一次的公开重置公告缓存（仅供参考，不代表个人账号已重置；数据源：[Codex Reset Radar](https://codexreset.today/api/)、[NextReset](https://nextreset.org/)、[GeminiReset.app](https://geminireset.app/) 改编摘要 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)、[OpenTheRank](https://opentherank.com/antigravity-reset/)）
- `manual-resets.json`：手动确认非定期重置记录（保存 24 小时庆祝时间与已消除的红点信号 ID，不会修改 `quota.json` 个人额度或消耗 Codex 重置卡）
- `ui-state.json`：桌宠位置、尺寸、漫步模式、小剧场开关等界面偏好

### 常见问题排查

1. **提示 `codex CLI is not in PATH` 或 `agy CLI is not in PATH`**
   - 重新打开一个新的 PowerShell，运行 `where.exe codex` 或 `where.exe agy` 检查是否已正确加入环境变量 `Path`。
   - 如果安装在自定义目录，请在 Windows“编辑系统环境变量”中添加该目录，或新建环境变量 `CODEX_BIN` / `AGY_BIN` 指向可执行文件完整路径，然后重启桌宠。
2. **PowerShell 提示“因为在此系统上禁止运行脚本”**
   - 使用前文带 `-ExecutionPolicy ByPass` 的命令执行安装，或在当前窗口临时执行 `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`。
3. **运行 `npm test` 或 `npm run dev:*` 报错提示 Node 版本过低**
   - 请升级到 Node.js 22 及以上版本（`node -v` 检查）。
