# AI Pet for Codex & Antigravity · Linux (GNOME Shell 50)

**English** | [简体中文](./README.zh-CN.md)

> **Branches / Platforms**
> - **Linux (GNOME Shell 50 Wayland)** — current branch (`main`)
> - **Windows Simple (Electron, prebuilt `.exe` in Releases)** — [`windows-simple` branch](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/windows-simple) · [Download Releases](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases)
> - **Windows Full (collaborator edition)** — [`windows` branch](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/windows)

A GNOME Shell 50 Wayland extension and a Python 3.14 quota collector (standard library only, zero third-party packages). It provides a top-bar quota meter and two independently roaming desktop pets for **Codex (GPT)** and **Antigravity (Gemini)**.

---

## 1. Environment Requirements

Before installing, make sure your Linux desktop meets the following requirements:

- **Desktop Environment**: GNOME Shell 50 on Wayland (`gnome-shell --version`)
- **Python**: Python **3.14 or later** (`python3 --version`) — uses only the Python standard library, no `pip` dependencies required
- **Service Manager**: `systemd --user` enabled (`systemctl --user status`)
- **CLI Tools**: At least one of **Codex CLI** (`codex`) or **Antigravity CLI** (`agy` v1.5.22+). You may install only the one you use; the widget shows unavailable quotas for any CLI that is not yet installed or signed in.

---

## 2. Install & Sign In to the CLIs

### 2.1 Codex CLI (`codex`) — for GPT / Codex Quotas

Choose one of the installation methods below:

- **Via npm** (requires Node.js / npm):
  ```bash
  npm install -g @openai/codex
  ```
- **Via standalone shell installer**:
  ```bash
  curl -fsSL https://chatgpt.com/codex/install.sh | sh
  ```
- **Via Homebrew**:
  ```bash
  brew install --cask codex
  ```

Verify the installation and sign in with your ChatGPT account:

```bash
codex --version
codex login           # Opens your browser to sign in with ChatGPT
# Headless / remote alternative: codex login --device-auth
codex login status    # Confirm you are signed in
```

Reference: [Codex app-server docs](https://learn.chatgpt.com/docs/app-server)

### 2.2 Antigravity CLI (`agy` >= 1.5.22) — for Gemini Quotas

Install the Antigravity CLI via the official installer:

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

By default `agy` is typically installed into `~/.local/bin/agy`. Make sure `~/.local/bin` is in your `PATH`:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

Sign in and verify quota output:

```bash
agy --version
agy                   # First run guides you through browser OAuth login (type /exit when done)
agy usage --json      # Verify JSON quota output works
```

If `agy` is installed outside your default `PATH`, export `AGY_BIN=/absolute/path/to/agy` before running `./scripts/install.sh`.

Reference: [Antigravity usage docs](https://antigravity.google/docs/cli/commands/usage/) · [Antigravity CLI reference](https://antigravity.google/docs/cli/reference)

---

## 3. One-Command Install & Enable AI Pet

Clone the repository and run the installer with `--enable`:

```bash
git clone https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
cd ai-pet-for-codex-and-antigravity

# Optional: export AGY_BIN=/absolute/path/to/agy if agy is not in PATH
./scripts/install.sh --enable
```

`./scripts/install.sh --enable` copies the extension and collector into your user data directory, checks CLI availability, reloads `systemd --user`, enables and starts both background units (`ai-pet-collector.service` and `ai-pet-resets.timer`), and enables `ai-pet@local`.

> **Manual / step-by-step alternative**
> ```bash
> python3 -B -m collector --once
> ./scripts/install.sh
> systemctl --user enable --now ai-pet-collector.service ai-pet-resets.timer
> gnome-extensions enable ai-pet@local
> ```

> **Notes**
> - If GNOME Shell has not discovered the installed extension yet, log out and log back in, then run `gnome-extensions enable ai-pet@local` again.
> - `./scripts/install.sh` reloads `systemd --user` and leaves your GNOME session running. It also records your current terminal `PATH` and optional `AGY_BIN` for the background service and **Refresh Now**.
> - Re-run `./scripts/install.sh` after updating the Linux sources or changing where `codex` / `agy` are installed.
> - To uninstall: run `./scripts/uninstall.sh` (add `--purge` to also remove cached quotas and saved preferences).

---

## 4. Collector, Widget & Interactions

### Quota Collector & Public Reset Announcements

- **Quota polling**: Default interval is 60 seconds. Use `--interval SECONDS` to change it or `--providers codex` to poll only Codex (the JSON output always contains both provider entries). `--output PATH` or `AI_PET_STATE_FILE` redirects collector output for standalone runs. The widget and **Refresh Now** read `~/.cache/ai-pet/quota.json`.
- **Schema v1**: Uses ISO 8601 UTC for `updatedAt` and Unix seconds for `resetsAt`. Missing reset times, durations, and percentages are `null`. The top bar shows the lowest reported remaining percentage for Codex and for the Gemini model groups; open the panel menu to inspect every reported window and its countdown.
- **Public reset announcements**: A separate 5-minute timer writes public reports to `~/.cache/ai-pet/resets.json` (run `systemctl --user start ai-pet-resets.service` to check immediately). The first successful check per product establishes a silent baseline. These are public community reports, not confirmation of an individual account balance.
- **Manual reset confirmation**: Red dots indicate unreviewed public reports for up to 24 hours. Yellow dots indicate scheduled resets within seven days. Each product has an always-available button to start or renew a 24-hour celebration and dismiss current reports. Undo restores live reminders. Only `~/.cache/ai-pet/manual-resets.json` changes, never your quota or reset cards.
- **Announcement sources**: [Codex Reset Radar](https://codexreset.today/api/), [NextReset](https://nextreset.org/), [GeminiReset.app](https://geminireset.app/) (adapted summaries, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), and [OpenTheRank](https://opentherank.com/antigravity-reset/).

### Desktop Pet Controls

- **Hover**: View the pet's real-time quota card
- **Right-click**: Pin / unpin the quota card
- **Left-click**: Pat the pet
- **Middle-click**: Play a skit on demand
- **Drag**: Move both pets to a new home position (saved in `~/.config/ai-pet/ui-state.json`; autonomous walking does not overwrite their saved home)
- **Wander Mode**: Pets roam independently across the bottom of the work area, or stay within 320 px of home when placed higher up. Hovering or pinning pauses only the selected pet. Each pet slows down below 25% remaining quota and sleeps at 0% in either the 5-hour or weekly window; the awake pet can walk over to visit.
- **Auto Skit / Play Skit / Quiet Skit**: **Auto Skit** enables automatic encounters, **Play Skit** triggers one immediately, and **Quiet Skit** suppresses skit dialogue as well as automatic reset and card reminders (head pats and explicit reset confirmations still display bubbles).

---

## 5. Data & Config Paths

| Path | Description |
| --- | --- |
| `~/.cache/ai-pet/quota.json` | Latest collected quota snapshot (Schema v1) |
| `~/.cache/ai-pet/resets.json` | Cached public reset announcements (5-minute timer) |
| `~/.cache/ai-pet/manual-resets.json` | Manual reset confirmation timestamps |
| `~/.config/ai-pet/ui-state.json` | Saved pet home coordinates and UI preferences |
| `~/.config/ai-pet/collector.json` | Saved workspace, Python path, `PATH`, and `AGY_BIN` for Refresh Now |

---

## 6. Troubleshooting

- **`AI Pet needs Python 3.14 or later`**: Upgrade Python 3 to 3.14+ and confirm with `python3 --version`.
- **Widget shows `codex CLI is not in PATH` or `agy CLI is not in PATH`**: Verify `which codex` / `which agy` in your terminal, ensure their directories are in `PATH` (or set `AGY_BIN`), and re-run `./scripts/install.sh` followed by `systemctl --user restart ai-pet-collector.service`.
- **Extension not found after install**: Log out of GNOME and log back in so GNOME Shell rescans `~/.local/share/gnome-shell/extensions/`, then run `gnome-extensions enable ai-pet@local`.
