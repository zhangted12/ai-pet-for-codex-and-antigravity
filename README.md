# AI Pet · Phase 1

A GNOME Shell 50 Wayland extension and a Python 3.14 quota collector. The collector uses the standard library. The widget provides a top-bar meter and two independently roaming pets.

## Setup

Sign in to `codex` with ChatGPT. For Gemini quotas, install and sign in to Antigravity CLI 1.5.22 or later. The widget displays unavailable quotas until the corresponding CLI is ready. [Codex app-server](https://learn.chatgpt.com/docs/app-server) · [Antigravity usage](https://antigravity.google/docs/cli/commands/usage/)

Run these commands from this workspace.

```bash
python3 -B -m collector --once
./scripts/install.sh
systemctl --user enable --now ai-pet-collector.service
systemctl --user enable --now ai-pet-resets.timer
gnome-extensions enable ai-pet@local
```

If GNOME Shell has not discovered the new symlink yet, log out and back in, then run the enable command again. The installer reloads the systemd user manager and leaves the GNOME session running. Rerun it after moving the workspace or changing the CLI search path. Export `AGY_BIN=/absolute/path/to/agy` before installation if needed. The installer records the terminal's `PATH` and optional `AGY_BIN` for the service and Refresh Now.

## Collector and widget

The separate five-minute timer writes public announcements to
`~/.cache/ai-pet/resets.json`. Run `systemctl --user start ai-pet-resets.service`
to check now. The first successful check per product sets a silent baseline.
These are public reports, not confirmation of an individual account balance.
If you see your own quota reset while a report is pending, use the confirmation
button under that product in the panel menu. The extension stores your choice in
`~/.cache/ai-pet/manual-resets.json` and celebrates for 24 hours from the click.
It does not change your quota or redeem a reset card.
Sources: [Codex Reset Radar](https://codexreset.today/api/), [NextReset](https://nextreset.org/),
[GeminiReset.app](https://geminireset.app/) (adapted summaries, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))
and [OpenTheRank](https://opentherank.com/antigravity-reset/).

The default poll interval is 60 seconds. Use `--interval SECONDS` to change it or `--providers codex` to poll only Codex. The JSON always contains both providers. Both `--output PATH` and `AI_PET_STATE_FILE` can redirect collector output for standalone runs. The widget and Refresh Now use `~/.cache/ai-pet/quota.json`.

Schema version 1 uses ISO 8601 UTC for `updatedAt` and Unix seconds for `resetsAt`. Missing reset times, durations, and percentages are `null`. The panel shows the lowest reported remaining percentage for Codex and for the Gemini model groups. Open the panel menu for every reported window and its reset countdown.

Hover over either pet for its quota, right-click to pin the card, left-click to pat, or middle-click to play a skit. Drag either pet to move both to a new home. The extension saves their home and preferences in `~/.config/ai-pet/ui-state.json`. Walking does not change their saved home.

With **Wander Mode** enabled, the pets roam independently across the bottom of the work area or stay within 320 pixels of home higher up. Hovering or pinning holds only the selected pet. Each pet slows below 25% and sleeps at 0% in either the five-hour or weekly window. The awake pet can walk back to visit. **Auto Skit** enables automatic encounters. **Play Skit** requests one on demand. **Quiet Skit** suppresses skit dialogue and automatic reset and card reminders. Head pats and explicit reset confirmations can still show bubbles.
