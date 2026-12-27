# AI Pet for Codex & Antigravity · Windows (Electron Edition)

**English** | [简体中文](./README.zh-CN.md)

> **Branches / Platforms**
> - **Windows (Electron, 3 editions: GPT / Gemini / Dual-Pet)** — current branch (`windows`)
> - **Linux (GNOME Shell 50 Wayland)** — switch to the [`main` branch](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main)

Native Windows desktop quota pet & AI coding companion built with **Electron 38 + pure Node.js ESM** (zero third-party runtime dependencies, **no Python required**). Supports building three standalone editions from one codebase: **GPT-only**, **Gemini-only**, and **Dual-Pet**.

### Feature Highlights
- **Multi-Provider Live Quota Dashboard**: Plugin registry supporting **Codex, Antigravity (Gemini), Claude Code, Cursor, and GitHub Copilot**, with automatic CLI discovery (including Microsoft Store Codex and local Antigravity Tools cache sync), 5-hour & weekly windows, burn-rate ETA estimates, and native recovery notifications.
- **Click-to-Open Action Hub & 8-Tab Feature Drawer**: Single-click any pet to open an orbital hub and full 8-tab drawer:
  1. **Care & RPG**: Pat, feed, dispatch jobs for coins, XP/levels, mood, and 7-day check-in streak;
  2. **AI Chat**: Offline persona chat + OpenAI-compatible API / local Ollama + **one-click screenshot Vision Q&A**;
  3. **Web & Desktop Launcher**: Curated AI portals + auto-detected Windows desktop apps + custom shortcuts;
  4. **Pomodoro & Wellness**: Focus timer, stretch/eye-care reminders, and hourly chime;
  5. **Notes & Todos**: Sticky notes and reward-bearing todo list;
  6. **Mini Games**: Built-in `2048`, Rock-Paper-Scissors, and `Bongo` typing rhythm mode;
  7. **Dev Tools**: Live CPU/RAM monitor, clipboard history ring buffer, and developer utilities;
  8. **Wardrobe & SFX**: **8 wearable SVG head accessories**, **16 achievements**, Web Audio SFX + 5 ambient focus soundscapes + TTS.
- **Global Spotlight Command Bar**: Press `Ctrl+Alt+Space` anytime for quick commands, safe math evaluation, and instant pet actions.
- **Per-Pet Skins & Activity Zones**: **5 built-in skins** (*Classic Cozy*, *Cyber Neon*, *Pixel Studio*, *Sakura Dream*, *Obsidian Gold*) selectable **independently per pet**, custom user skin packs, plus **5 activity range modes** (defaulting to the bottom taskbar strip, with bottom-right, bottom-left, lower-half, and full-screen options).
- **Real-Time Agent Activity Hooks**: Local HTTP listener at `http://127.0.0.1:17823/event` with visual Diagnostics panel so pets react live when coding agents think, code, run tests, or await approval.

---

## 1. Three Editions Overview

| Edition | Flavor ID | Product Name | Executable | Included Pets & Quota Sources | Data / Cache Directory |
| --- | --- | --- | --- | --- | --- |
| **GPT Only** | `gpt` | `AI Pet (GPT)` | `ai-pet-gpt.exe` | Dragon pet (Codex / GPT) | `%LOCALAPPDATA%\ai-pet-gpt` |
| **Gemini Only** | `gemini` | `AI Pet (Gemini)` | `ai-pet-gemini.exe` | Cat pet (Antigravity / Gemini) | `%LOCALAPPDATA%\ai-pet-gemini` |
| **Dual-Pet** | `both` | `AI Pet` | `ai-pet.exe` | Dragon + Cat (Codex + Antigravity) | `%LOCALAPPDATA%\ai-pet` |

Edition isolation highlights:
- Packaging automatically excludes unused pet sprites (`gpt` omits `assets/antigravity/`, `gemini` omits `assets/codex/`).
- Each edition has its own `appId`, icons, single-instance lock, data directory, and auto-launch entry, so **GPT Only** and **Gemini Only** can even run side by side without conflicts.
- Single-pet editions only poll their respective CLI and public reset announcement feeds, and automatically adapt tray menus and skits.

---

## 2. Environment Setup (Windows)

### 2.1 Node.js 22+ (for running from source or building `.exe` installers)

- **No Python needed**: The Linux Python collector daemon is fully ported to built-in Node.js modules.
- **Packaged `.exe` users**: End users running a built NSIS installer or portable `.exe` do **not** need Node.js or Python — only the AI CLI(s) below.
- **Developers / Builders**: Install **Node.js 22 LTS or newer** (provides built-in `fetch` and `node:test`):
  - Via winget (PowerShell):
    ```powershell
    winget install OpenJS.NodeJS.LTS
    ```
  - Or download the Windows installer from https://nodejs.org/
  - Reopen PowerShell and verify:
    ```powershell
    node -v   # Should be v22.0.0 or higher
    npm -v
    ```

### 2.2 Install & Sign In to the AI CLIs

Install the CLI(s) matching the edition you want to use (if a CLI is missing or not signed in, the pet still starts and shows an unavailable status in its quota card):

#### A. Codex CLI (`codex`) — for GPT / Dual-Pet editions

Choose one installation method in PowerShell:

- **Option 1: Official Windows PowerShell installer**
  ```powershell
  powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
  ```
- **Option 2: Via npm** (if you already installed Node.js)
  ```powershell
  npm install -g @openai/codex
  ```

Reopen PowerShell, verify, and sign in with your ChatGPT account:

```powershell
codex --version
codex login          # Opens your browser to sign in with ChatGPT
# Headless alternative: codex login --device-auth
codex login status
```

- Custom binary path (optional): Set Windows environment variable `CODEX_BIN` to the full path of `codex.exe` or `codex.cmd`.
- Reference: [Codex app-server docs](https://learn.chatgpt.com/docs/app-server)

#### B. Antigravity CLI (`agy` >= 1.5.22) — for Gemini / Dual-Pet editions

Choose one installation method:

- **PowerShell (recommended)**:
  ```powershell
  irm https://antigravity.google/cli/install.ps1 | iex
  ```
- **Command Prompt (CMD)**:
  ```cmd
  curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd
  ```

Reopen your terminal, sign in, and verify JSON quota output:

```powershell
agy --version
agy                  # First run opens your browser for Google OAuth sign-in (type /exit when done)
agy usage --json     # Verify quota JSON is returned
```

- Custom binary path (optional): Set Windows environment variable `AGY_BIN` to the full path of `agy.exe` or `agy.cmd`.
- Reference: [Antigravity usage docs](https://antigravity.google/docs/cli/commands/usage/) · [Antigravity CLI reference](https://antigravity.google/docs/cli/reference)

---

## 3. Clone, Install Dependencies & Run Locally

```powershell
git clone -b windows --single-branch https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
cd ai-pet-for-codex-and-antigravity

npm install
```

Run in development mode:

```powershell
# Launch GPT-only edition
npm run dev:gpt

# Launch Gemini-only edition
npm run dev:gemini

# Launch Dual-Pet edition
npm run dev:both
```

Run unit tests (53 built-in `node:test` tests, zero external test dependencies):

```powershell
npm test
```

> Silent Windows launcher: Double-click `Launch-AI-Pet.vbs` in the project root to start the Dual-Pet edition in the background with no console window.

Regenerate icons (or sync sprites if Linux `../extension/ai-pet@local/assets/` is present):

```powershell
npm run sync-assets
```

---

## 4. Build Windows Installers & Portable Executables

Run `electron-builder` on Windows to produce both **NSIS installers (`*-setup.exe`)** and **single-file portable executables (`*-portable.exe`)**:

```powershell
# Build a single edition
npm run build:gpt
npm run build:gemini
npm run build:both

# Build all three editions in one run
npm run build:all
```

To build an unpacked directory only (faster for local verification):

```powershell
npm run build:both -- --dir
```

### Build Outputs

- **GPT Only** (`dist/gpt/`): `ai-pet-gpt-1.0.0-win-x64-setup.exe`, `ai-pet-gpt-1.0.0-win-x64-portable.exe`
- **Gemini Only** (`dist/gemini/`): `ai-pet-gemini-1.0.0-win-x64-setup.exe`, `ai-pet-gemini-1.0.0-win-x64-portable.exe`
- **Dual-Pet** (`dist/both/`): `ai-pet-1.0.0-win-x64-setup.exe`, `ai-pet-1.0.0-win-x64-portable.exe`

> The build script temporarily writes `flavor.json` during packaging and automatically cleans it up afterwards.

---

## 5. Desktop Interactions & System Tray

### Pet Interactions & Shortcuts
- **Hover**: Show the pet's live quota card (5-hour window, weekly quota, burn-rate ETA, and reset countdown).
- **Left-click**: Open the orbital **Action Hub** (Care, AI Chat, Web & Apps, Pomodoro, Notes, Mini Games, Dev Tools, Wardrobe & SFX); click the pet again or click the empty center ring to close.
- **Double-click**: Head pat (triggers persona lines, heart particles, and animations; in Dual-Pet mode, repeatedly patting one pet triggers jealousy & makeup skits).
- **Left-drag**: Drag each pet independently with per-pet saved positions, clamped smoothly to your selected Activity Range (bottom taskbar strip by default).
- **Global Shortcuts**: `Ctrl+Alt+Space` Spotlight bar, `Ctrl+Alt+P` Action Hub, `Ctrl+Alt+M` AI Chat drawer.
- **Non-focus-stealing click-through**: Transparent overlay runs with `WS_EX_NOACTIVATE` so clicking pets never steals focus from editors or games, while transparent areas remain click-through.

### System Tray
- **Left-click tray icon**: Toggle the quota details card.
- **Hover tray icon**: Live quota summary (e.g., `GPT 85%`, `Gemini 82%`, or `GPT 85% · Gemini 82%`).
- **Right-click tray menu**: Live summary, Open Quota Details, Hide/Show Pets, Wander Mode, Pet Size (`64px`–`192px`), Refresh Now, Auto Skit / Quiet Skit / Play Skit, Preview States, Launch at Startup (packaged Windows installs), and Quit.

---

## 6. Local Data Directories & Reset Sources

Each edition stores its data under `%LOCALAPPDATA%`:
- GPT Only: `%LOCALAPPDATA%\ai-pet-gpt\`
- Gemini Only: `%LOCALAPPDATA%\ai-pet-gemini\`
- Dual-Pet: `%LOCALAPPDATA%\ai-pet\`

Files inside each directory:
- `quota.json`: Latest quota snapshot (Schema v1, ISO 8601 UTC timestamps)
- `resets.json`: Public reset announcements synced every 5 minutes (informational only; sources: [Codex Reset Radar](https://codexreset.today/api/), [NextReset](https://nextreset.org/), [GeminiReset.app](https://geminireset.app/) adapted summaries under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and [OpenTheRank](https://opentherank.com/antigravity-reset/))
- `manual-resets.json`: Manual "Confirm Reset" records (24-hour celebration, does not modify account quota)
- `ui-state.json`: Home position, pet size, Wander Mode, and skit preferences

---

## 7. Troubleshooting

- **`codex CLI is not in PATH` or `agy CLI is not in PATH`**:
  1. Open a new PowerShell window and run `where.exe codex` or `where.exe agy` to check if the CLI is in your `PATH`.
  2. If installed in a custom directory, add it to your Windows `Path` environment variable (or set `CODEX_BIN` / `AGY_BIN` to the full executable path) and restart AI Pet.
- **PowerShell script execution blocked**: Run PowerShell as normal user and use `powershell -ExecutionPolicy ByPass -c "..."` as shown in the install commands above.
