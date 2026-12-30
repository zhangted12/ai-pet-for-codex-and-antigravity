# AI Pet for Codex & Antigravity · Linux（GNOME Shell 50 版）

[English](./README.md) | **简体中文**

> **多平台分支说明**
> - **Linux（GNOME Shell 50 Wayland 扩展版）**：当前分支（`main`）
> - **Windows 精简版（Electron，可在 Releases 直接下载 `.exe`）**：[`windows-simple` 分支](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/windows-simple) · [前往下载 Releases](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases)
> - **Windows 完整版（合作者维护）**：[`windows` 分支](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/windows)

一个面向 **GNOME Shell 50 (Wayland)** 的桌面扩展与 **Python 3.14** 额度采集器（纯标准库实现，零第三方依赖），在顶栏提供实时额度指示器，并在桌面上饲养两只可自由漫步的 AI 桌宠（**Codex / GPT** 与 **Antigravity / Gemini**）。

---

## 1. 环境准备

在安装本项目前，请先确认你的 Linux 系统满足以下条件：

- **桌面环境**：GNOME Shell 50（Wayland 会话），可通过 `gnome-shell --version` 查看版本。
- **Python 环境**：Python **3.14 或更高版本**，可通过 `python3 --version` 检查（仅使用标准库，**无需安装任何 pip 依赖**）。
- **用户级服务管理**：已启用 `systemd --user`（可通过 `systemctl --user status` 验证）。
- **AI CLI 工具**：至少安装并登录 **Codex CLI (`codex`)** 或 **Antigravity CLI (`agy` >= 1.5.22)** 之一。若你只使用其中一个平台，另一个桌宠会显示“未就绪/不可用”，不影响正常使用。

---

## 2. 安装并登录 CLI

桌宠通过本地官方 CLI 读取账号实时额度，不保存密码或 Token。请按需完成以下配置：

### 2.1 安装与登录 Codex CLI（用于 GPT / Codex 额度）

任选以下一种安装方式：

- **方式一：通过 npm 安装**（需先安装 Node.js / npm）
  ```bash
  npm install -g @openai/codex
  ```
- **方式二：使用官方独立安装脚本**（无需 Node.js）
  ```bash
  curl -fsSL https://chatgpt.com/codex/install.sh | sh
  ```
- **方式三：使用 Homebrew 安装**
  ```bash
  brew install --cask codex
  ```

安装完成后验证版本并登录 ChatGPT 账号：

```bash
codex --version
codex login           # 会自动打开浏览器完成 ChatGPT 账号登录
# 若在无浏览器/远程环境下，请使用：codex login --device-auth
codex login status    # 确认已处于登录状态
```

官方文档：[Codex app-server 文档](https://learn.chatgpt.com/docs/app-server)

### 2.2 安装与登录 Antigravity CLI（用于 Gemini 额度，需 1.5.22+）

使用官方安装脚本安装 `agy`：

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

默认情况下 `agy` 通常安装在 `~/.local/bin/agy`。请确认该目录已加入 `PATH`（可写入 `~/.bashrc` 或 `~/.zshrc`）：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

验证安装、登录 Google 账号并测试额度查询：

```bash
agy --version
agy                   # 首次运行按提示在浏览器完成 Google OAuth 登录（完成后输入 /exit 退出）
agy usage --json      # 验证能正常输出 JSON 格式的额度数据
```

> 如果 `agy` 不在默认 `PATH` 中，可以在运行安装脚本前指定绝对路径：
> ```bash
> export AGY_BIN=/绝对路径/到/agy
> ```

官方文档：[Antigravity usage 命令](https://antigravity.google/docs/cli/commands/usage/) · [Antigravity CLI 参考文档](https://antigravity.google/docs/cli/reference)

---

## 3. 一键安装与启用项目

克隆仓库后只需一条命令即可完成安装、启动后台服务并启用扩展：

```bash
git clone https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
cd ai-pet-for-codex-and-antigravity

# 如 agy 不在 PATH 中，可先执行：export AGY_BIN=/absolute/path/to/agy
./scripts/install.sh --enable
```

`./scripts/install.sh --enable` 会自动完成：部署扩展与采集器到用户数据目录、检测 `codex`/`agy` CLI 状态、重载并启动 `ai-pet-collector.service` 与 `ai-pet-resets.timer`、启用 `ai-pet@local` GNOME 扩展。

> **分步安装方式（可选）**
> ```bash
> python3 -B -m collector --once
> ./scripts/install.sh
> systemctl --user enable --now ai-pet-collector.service ai-pet-resets.timer
> gnome-extensions enable ai-pet@local
> ```

> **注意事项**
> - 如果执行 `gnome-extensions enable ai-pet@local` 提示找不到扩展，说明 GNOME Shell 尚未发现新安装的扩展，**注销当前桌面会话并重新登录**后，再次运行该命令即可。
> - `./scripts/install.sh` 会自动重载 systemd 用户服务且不会重启你的 GNOME 会话，同时会记录当前终端的 `PATH` 与可选的 `AGY_BIN`，供后台服务和“立即刷新（Refresh Now）”使用。
> - 如果后续更新了 Linux 源码或修改了 CLI 的安装路径，请重新运行一次 `./scripts/install.sh`。
> - 如需卸载：运行 `./scripts/uninstall.sh`（追加 `--purge` 可一并清理 `~/.cache/ai-pet` 和 `~/.config/ai-pet`）。

---

## 4. 采集器、面板与桌宠交互说明

### 额度采集与公开重置公告

- **轮询周期**：默认每 60 秒采集一次。可通过 `--interval SECONDS` 调整间隔，或通过 `--providers codex` 仅轮询 Codex（输出的 JSON 始终包含两个 provider 字段）。支持通过 `--output PATH` 或环境变量 `AI_PET_STATE_FILE` 重定向独立运行时的输出路径；面板与立即刷新默认读取 `~/.cache/ai-pet/quota.json`。
- **数据格式（Schema v1）**：`updatedAt` 采用 ISO 8601 UTC 时间，`resetsAt` 采用 Unix 秒级时间戳；缺失的重置时间、窗口时长与百分比为 `null`。顶栏显示 Codex 与 Gemini 各模型组中最低的剩余百分比，点击顶栏图标可查看全部窗口及重置倒计时。
- **公开重置公告**：独立的 5 分钟定时器将社区公开重置公告写入 `~/.cache/ai-pet/resets.json`（可执行 `systemctl --user start ai-pet-resets.service` 立即检查）。每个产品的首次成功检查会建立静默基线。公开公告仅供参考，不代表个人账号额度已确认重置。
- **手动确认已重置**：红点表示 24 小时内未处理的公共重置信号，黄点表示未来 7 天预告。即使没有信号，也可在各产品下确认官方非定期重置，消除当前红点并开始 24 小时庆祝。再次确认重新计时，撤销恢复有效提醒。操作只写入 `~/.cache/ai-pet/manual-resets.json`，不修改个人额度或消耗重置卡。
- **公告数据源**：[Codex Reset Radar](https://codexreset.today/api/)、[NextReset](https://nextreset.org/)、[GeminiReset.app](https://geminireset.app/)（改编摘要，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）及 [OpenTheRank](https://opentherank.com/antigravity-reset/)。

### 桌宠交互方式

- **鼠标悬停**：查看该桌宠的实时额度卡片
- **右键点击**：固定 / 取消固定额度卡片
- **左键点击**：摸头互动
- **中键点击**：立即触发一次小剧场
- **鼠标拖拽**：将两只桌宠一起拖动到新的“家”位置（保存在 `~/.config/ai-pet/ui-state.json`，自由漫步不会覆盖已保存的家位置）
- **漫步模式（Wander Mode）**：开启后两只桌宠会在工作区底部独立漫步；若“家”放在屏幕上方，则会在距家 320px 范围内活动。悬停或固定卡片仅暂停当前选中的那一只。剩余额度低于 25% 时移动变慢，5 小时或周窗口任一归零时进入睡眠，清醒的另一只还会走回来探望。
- **小剧场设置**：**Auto Skit** 开启自动相遇小剧场；**Play Skit** 立即播放一次；**Quiet Skit** 静默模式，隐藏小剧场对白及自动重置/重置卡提醒（摸头和手动确认重置仍会显示气泡）。

---

## 5. 本地数据与配置文件路径

| 文件路径 | 说明 |
| --- | --- |
| `~/.cache/ai-pet/quota.json` | 最近一次采集的额度快照（Schema v1） |
| `~/.cache/ai-pet/resets.json` | 每 5 分钟同步一次的公开重置公告缓存 |
| `~/.cache/ai-pet/manual-resets.json` | 手动点击“确认已重置”的时间记录 |
| `~/.config/ai-pet/ui-state.json` | 桌宠“家”位置及扩展偏好设置 |
| `~/.config/ai-pet/collector.json` | 安装脚本记录的工作目录、Python 路径、`PATH` 与 `AGY_BIN` |

---

## 6. 常见问题排查

1. **提示 `AI Pet needs Python 3.14 or later`**
   请安装或升级到 Python 3.14+，并确认 `python3 --version` 指向 3.14+ 版本。
2. **桌宠卡片显示 `codex CLI is not in PATH` 或 `agy CLI is not in PATH`**
   在终端确认 `which codex` / `which agy` 能够找到可执行文件，确保对应目录位于 `PATH` 中（或导出 `AGY_BIN`），然后重新执行 `./scripts/install.sh` 并重启服务：
   ```bash
   systemctl --user restart ai-pet-collector.service
   ```
3. **执行 `gnome-extensions enable ai-pet@local` 提示未找到扩展**
   注销 GNOME 会话并重新登录后再次运行该命令即可。
4. **查看后台采集日志**
   ```bash
   journalctl --user -u ai-pet-collector.service -n 50 --no-pager
   ```
