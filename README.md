<div align="center">

<img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/assets/icons/tray-both.png" alt="AI Pet Logo" width="76" height="76" />

# AI Pet for Codex & Antigravity · Windows Edition

**A native Windows desktop companion combining live AI quota tracking, RPG care, AI vision chat, Pomodoro focus, mini-games, and real-time coding agent reactions.**

**English** · [简体中文](./README.zh-CN.md) · [📦 Download Latest Release (.exe)](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases/latest) · [🐧 Linux GNOME (`main`)](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main)

[![Electron](https://img.shields.io/badge/Electron-38.8-47848F?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Zero Runtime Deps](https://img.shields.io/badge/Runtime%20Deps-0-blueviolet?style=flat-square)](#)
[![Tests](https://img.shields.io/badge/Unit%20Tests-53%20Passing-2ea44f?style=flat-square)](#4-development--testing)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=flat-square&logo=windows&logoColor=white)](#5-build-windows-installers--portable-executables)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](#)

<br />

<img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/docs/images/demo-action-hub.jpg" alt="AI Pet Live Screenshot: Dual Companions, Accessories & Orbital Action Hub" width="100%" />

</div>

---

> **Branches / Platforms**
> - **Windows (Electron 38, 3 editions: GPT / Gemini / Dual-Pet)** — current branch (`windows`)
> - **Linux (GNOME Shell Wayland)** — switch to [`main` branch](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/tree/main) (shared core synced in `packages/linux-gnome/`)

Built with **Electron 38 + pure Node.js ESM** (zero third-party runtime dependencies, **no Python required**). Packages into three standalone Windows editions (**GPT Only**, **Gemini Only**, and **Dual-Pet**) ready for end users right out of the box.

---

## ✨ Meet the Companions

| Companion | Provider | Personality & Highlights |
| --- | --- | --- |
| 🐉 **Dragon Girl** | Codex / GPT | Tsundere silver-haired dragon with animated wings & tail, double-click headpat reactions, and dual-pet jealousy skits |
| 🐱 **Cat Girl** | Antigravity / Gemini | Energetic anti-gravity cat companion with live 5h + weekly quota tracking, 5 independent skins, and 8 fitted head accessories |
| 🦊 **Fox** · 🦉 **Owl** · 🐕 **Shiba** | Claude Code / Cursor / Copilot | Built-in SVG companions via the plugin registry, toggleable anytime in **Settings → Providers** |

---

## 🚀 Live Screenshots & Feature Highlights

<div align="center">

<table>
  <tr>
    <th width="50%" align="center">📊 Live Quota Hover Card &amp; Dual-Pet Panel</th>
    <th width="50%" align="center">🎨 Skins Workshop (Independent Per-Pet Skins)</th>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/docs/images/demo-quota-card.jpg" alt="Live Quota Hover Card and Panel Screenshot" width="100%" /></td>
    <td width="50%" align="center"><img src="https://cdn.jsdelivr.net/gh/zhangted12/ai-pet-for-codex-and-antigravity@windows/docs/images/demo-skins-settings.jpg" alt="Skins Workshop Per-Pet Selector Screenshot" width="100%" /></td>
  </tr>
</table>

</div>

<br />

| Module | Highlights |
| --- | --- |
| 📊 **Multi-Provider Live Quota Dashboard** | Plugin registry for **Codex, Antigravity (Gemini), Claude Code, Cursor, and GitHub Copilot** with automatic CLI discovery (including Microsoft Store Codex and local Antigravity Tools quota cache sync), 5-hour & weekly windows, burn-rate ETA forecasts, and native desktop recovery notifications. |
| 🎡 **Orbital Action Hub & 8-Tab Drawer** | Single-click any pet to open a sleek orbital quick wheel and full **8-tab companion drawer**, backed by kernel cursor tracking so it stays reliably clickable even over fullscreen apps and games. |
| 💕 **RPG Care, Wardrobe & Ambient SFX** | Headpats, feeding, coin-earning jobs, XP levels, 7-day check-in streak, **16 achievements**, **8 wearable SVG head accessories** (crown, headset, shades, grad cap, ribbon, wizard hat, sakura, halo), Web Audio SFX + 5 ambient focus soundscapes + TTS. |
| 💬 **AI Chat & Screenshot Vision Q&A** | Offline persona dialogue + OpenAI-compatible API / local Ollama + **one-click screen capture to ask your pet about your screen**. |
| 🍅 **Productivity Toolkit & Mini Games** | Curated AI web portals & auto-detected Windows desktop launcher, Pomodoro focus + stretch/eye-care reminders + hourly chime, sticky notes & todos, live CPU/RAM monitor + clipboard history, plus built-in **`2048`, Rock-Paper-Scissors, and `Bongo` typing rhythm** games. |
| ⚡ **Global Spotlight Bar** | Press `Ctrl+Alt+Space` anytime for quick pet actions, skin switching, and safe math evaluation. |
| 🎨 **5 Independent Skins & 5 Activity Zones** | **Classic Cozy, Cyber Neon, Pixel Studio, Sakura Dream, and Obsidian Gold** selectable **independently per pet** (plus community skin packs), and **5 activity ranges** defaulting to the **bottom taskbar strip** (with bottom-right, bottom-left, lower-half, and full-screen options). |
| 🤖 **Real-Time Agent Activity Hooks** | Local HTTP server at `http://127.0.0.1:17823/event` with visual Diagnostics panel so pets react live when your coding agents think, code, test, or await approval. |

---

## 1. Three Editions Overview

Download pre-built **NSIS installers (`*-setup.exe`)** or **single-file portable executables (`*-portable.exe`)** directly from [**GitHub Releases**](https://github.com/zhangted12/ai-pet-for-codex-and-antigravity/releases/latest) — end users do **not** need Node.js or Python installed:

| Edition | Flavor ID | Product Name | Executable | Included Pets & Quota Sources | Data Directory |
| --- | --- | --- | --- | --- | --- |
| **Dual-Pet (Recommended)** | `both` | `AI Pet` | `ai-pet.exe` | Dragon + Cat (Codex + Antigravity) | `%LOCALAPPDATA%\ai-pet` |
| **GPT Only** | `gpt` | `AI Pet (GPT)` | `ai-pet-gpt.exe` | Dragon pet (Codex / GPT) | `%LOCALAPPDATA%\ai-pet-gpt` |
| **Gemini Only** | `gemini` | `AI Pet (Gemini)` | `ai-pet-gemini.exe` | Cat pet (Antigravity / Gemini) | `%LOCALAPPDATA%\ai-pet-gemini` |

Each edition ships with isolated `appId`, icons, sprites, single-instance locks, and `%LOCALAPPDATA%` storage so GPT-only and Gemini-only editions can even run side by side.

---

## 2. Quota Providers Setup (Optional)

> AI Pet works out of the box even without any CLI installed (for RPG care, chat, Pomodoro, mini-games, launcher, and hooks). Connecting your CLI(s) unlocks live 5-hour & weekly quota tracking.

- **Codex (Dragon / GPT)**: Auto-detects Microsoft Store `OpenAI.Codex` or `codex` CLI (`npm install -g @openai/codex && codex login`). Optional override via **Settings → Providers** or `CODEX_BIN`.
- **Antigravity / Gemini (Cat)**: Auto-detects `agy` CLI (`irm https://antigravity.google/cli/install.ps1 | iex`) or local **Antigravity Tools** non-secret quota cache (never reads OAuth tokens or secrets). Optional override via **Settings → Providers** or `AGY_BIN`.

---

## 3. Clone & Install (Developers)

Requires **Node.js 22 LTS+** (no Python required):

```powershell
git clone -b windows --single-branch https://github.com/zhangted12/ai-pet-for-codex-and-antigravity.git
cd ai-pet-for-codex-and-antigravity

npm install
```

---

## 4. Development & Testing

```powershell
# Run Dual-Pet / GPT-only / Gemini-only editions
npm run dev:both
npm run dev:gpt
npm run dev:gemini

# Run all 53 built-in unit tests (zero external test dependencies)
npm test
```

> 💡 **Silent background launch**: Double-click `Launch-AI-Pet.vbs` in the repo root to start AI Pet cleanly without a console window.

---

## 5. Build Windows Installers & Portable Executables

```powershell
# Build a single edition or all three editions at once
npm run build:both
npm run build:gpt
npm run build:gemini
npm run build:all

# Unpacked directory build for fast local verification
npm run build:both -- --dir
```

Outputs are written to `dist/<flavor>/` (`*-1.1.0-win-x64-setup.exe` and `*-1.1.0-win-x64-portable.exe`).

---

## 6. Interactions & Shortcuts

- **Hover**: Show real-time quota card (5-hour window, weekly quota, burn-rate ETA, reset countdown).
- **Left-click**: Open the orbital **Action Hub** (click the pet again, click the center ring, or right-click the wheel to close).
- **Double-click**: Headpat interaction with persona lines, particle bursts, and jealousy/makeup skits.
- **Left-drag**: Drag each pet independently with per-pet saved positions, clamped smoothly to your selected Activity Range (bottom taskbar strip by default).
- **Global Shortcuts**: `Ctrl+Alt+Space` Spotlight Bar · `Ctrl+Alt+P` Action Hub · `Ctrl+Alt+M` AI Chat.
- **Non-focus-stealing overlay**: Uses `WS_EX_NOACTIVATE` so clicking pets never steals focus from your IDE or games, while transparent regions remain click-through.

---

## 7. Local Data & Troubleshooting

All state is stored under `%LOCALAPPDATA%\ai-pet[-gpt|-gemini]\` (`quota.json`, `resets.json`, `ui-state.json`, `history.jsonl`, `rpg-state.json`, `achievements.json`, `notes.json`).

- **CLI not found**: Open **Settings → Providers** and click **Auto-Detect CLIs**, or paste your custom binary path.
- **Node version error**: Upgrade to Node.js 22+ (`winget install OpenJS.NodeJS.LTS`).
