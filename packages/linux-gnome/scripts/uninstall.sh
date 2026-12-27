#!/bin/sh
set -eu

data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
config_home=${XDG_CONFIG_HOME:-"$HOME/.config"}
cache_home=${XDG_CACHE_HOME:-"$HOME/.cache"}

extension="$data_home/gnome-shell/extensions/ai-pet@local"
systemd_dir="$config_home/systemd/user"

if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions disable ai-pet@local 2>/dev/null || true
fi

if command -v systemctl >/dev/null 2>&1; then
    systemctl --user disable --now \
        ai-pet-collector.service \
        ai-pet-resets.timer \
        ai-pet-resets.service 2>/dev/null || true
fi

for unit in ai-pet-collector.service ai-pet-resets.service ai-pet-resets.timer; do
    rm -f -- "$systemd_dir/$unit"
done

if [ -L "$extension" ]; then
    rm -f -- "$extension"
elif [ -e "$extension" ]; then
    printf 'Skipped %s (not a symlink; remove manually if desired)\n' "$extension" >&2
fi

if command -v systemctl >/dev/null 2>&1; then
    systemctl --user daemon-reload 2>/dev/null || true
fi

printf '%s\n' 'Uninstalled AI Pet GNOME extension and systemd user units.'
printf 'Optional: remove cached state and config with:\n  rm -rf -- "%s/ai-pet" "%s/ai-pet"\n' \
    "$cache_home" "$config_home"
