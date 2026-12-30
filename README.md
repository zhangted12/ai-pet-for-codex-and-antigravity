# AI Pet for Codex & Antigravity · Windows (Electron Edition)

**English** | [简体中文](./README.zh-CN.md)

> **Branches / Platforms**
> - **Windows Simple (Electron, 3 editions: GPT / Gemini / Dual-Pet)** — current branch (`windows-simple`)
> - **Windows Full (collaborator edition)** — [`windows` branch](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/windows)
> - **Linux (GNOME Shell 50 Wayland)** — [`main` branch](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main)

Native Windows desktop quota pet built with **Electron + pure Node.js ESM** (zero third-party runtime dependencies, **no Python required**). Supports building three standalone editions from one codebase: **GPT-only**, **Gemini-only**, and **Dual-Pet**.

---

## Quick Start (End Users — No Coding Required)

1. **Download a prebuilt `.exe`** from the [Releases page](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases) (look for **`windows-simple-v*`** releases):
   - **`*-setup.exe`**: Standard installer (desktop & Start Menu shortcuts, optional auto-start).
   - **`*-portable.exe`**: Standalone portable executable (just double-click to run, no installation needed).
   - Packaged builds already include Electron & Node.js — **you do NOT need to install Node.js, Python, or Git**.
2. **Install & sign in to the CLI(s)** matching your edition (see [Section 2.2](#22-install--sign-in-to-the-ai-clis) below):
   - GPT / Codex: `codex login`
   - Gemini / Antigravity: `agy`
3. **Launch AI Pet** — hover a pet for quotas, left-click to pat, right-click to pin, drag to move!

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
git clone -b windows-simple --single-branch https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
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

Run unit tests (zero external test dependencies):

```powershell
npm test
```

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

### Pet Interactions
- **Hover**: Show the pet's real-time quota card (5-hour window, weekly quota, and reset countdown).
- **Right-click**: Pin / unpin the quota card.
- **Left-click**: Head pat (triggers lines and happy animation; in Dual-Pet mode, repeatedly patting one pet triggers jealousy & makeup skits).
- **Middle-click**: Play a skit immediately (dual skit in Dual-Pet mode, solo skit in single-pet mode).
- **Left-drag**: Move the pet's home position (snaps near screen bottom/edges and persists automatically).
- **Click-through**: Transparent overlay areas are fully click-through; only pets, cards, and bubbles capture mouse input.

### System Tray
- **Left-click tray icon**: Toggle the Quota Details panel.
- **Hover tray icon**: Live quota summary with reset alert indicators (e.g., `GPT 85%`, `Gemini 82%`, `GPT 85% 🔴 · Gemini 82% 🟡`).
- **Right-click tray menu**: Live summary, Open Quota Details, always-available per-product **Confirm Official Ad-hoc Reset** / **Undo** actions, Hide/Show Pets, Wander Mode, Pet Size (`64px`–`192px`), Refresh Now, Auto Skit / Quiet Skit / Play Skit, Preview States, Launch at Startup (packaged Windows installs), and Quit.

---

## 6. Public Reset Announcements, Manual Confirmation & Local Data

### Public Reset Announcements & Manual Reset Confirmation
- **Red dot (`🔴`) — Unreviewed public reset report (up to 24h)**: Shown in the tray tooltip/menu header and as highlighted red lines with clickable source links in the Quota Details panel. Public community signals are informational only and **never** auto-celebrate.
- **Yellow dot (`🟡`) — Scheduled official reset (within 7 days)**: Shown in the tray tooltip/menu header and as yellow countdown/forecast lines in the Quota Details panel. Scheduled forecasts **never** auto-promote to celebrated after ETA (once the scheduled time passes, they appear as an unreviewed red reminder for up to 24 hours).
- **Always-available Confirm & Undo controls**: Each active product in the current edition has an always-available button — in **both** the System Tray menu and the Quota Details panel — to start or renew a 24-hour manual celebration and dismiss current red reports, **even when no public signal is present**. Clicking **Undo** clears the manual celebration and restores any still-live red reminders.
- **No impact on personal quotas**: Confirm and Undo only write to `manual-resets.json`. Your personal quotas in `quota.json` and Codex reset cards are never modified or redeemed.

### Local Data Directories (`%LOCALAPPDATA%`)

Each edition stores its data under `%LOCALAPPDATA%`:
- GPT Only: `%LOCALAPPDATA%\ai-pet-gpt\`
- Gemini Only: `%LOCALAPPDATA%\ai-pet-gemini\`
- Dual-Pet: `%LOCALAPPDATA%\ai-pet\`

Files inside each directory:
- `quota.json`: Latest quota snapshot (Schema v1, ISO 8601 UTC timestamps)
- `resets.json`: Public reset announcements synced every 5 minutes (informational only; sources: [Codex Reset Radar](https://codexreset.today/api/), [NextReset](https://nextreset.org/), [GeminiReset.app](https://geminireset.app/) adapted summaries under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and [OpenTheRank](https://opentherank.com/antigravity-reset/))
- `manual-resets.json`: Manual confirmation records (24-hour celebration & dismissed signal IDs; never modifies `quota.json` or Codex reset cards)
- `ui-state.json`: Home position, pet size, Wander Mode, and skit preferences

---

## 7. Troubleshooting

- **`codex CLI is not in PATH` or `agy CLI is not in PATH`**:
  1. Open a new PowerShell window and run `where.exe codex` or `where.exe agy` to check if the CLI is in your `PATH`.
  2. If installed in a custom directory, add it to your Windows `Path` environment variable (or set `CODEX_BIN` / `AGY_BIN` to the full executable path) and restart AI Pet.
- **PowerShell script execution blocked**: Run PowerShell as normal user and use `powershell -ExecutionPolicy ByPass -c "..."` as shown in the install commands above.
