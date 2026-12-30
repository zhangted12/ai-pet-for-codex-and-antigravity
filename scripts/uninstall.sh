#!/bin/sh
set -eu

purge=0
for arg in "$@"; do
    case "$arg" in
        --purge)
            purge=1
            ;;
        -h|--help)
            printf '%s\n' 'Usage: ./scripts/uninstall.sh [--purge]'
            printf '%s\n' '  --purge  Also remove ~/.cache/ai-pet and ~/.config/ai-pet.'
            exit 0
            ;;
        *)
            printf 'Unknown argument: %s\n' "$arg" >&2
            exit 2
            ;;
    esac
done

if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions disable ai-pet@local >/dev/null 2>&1 || true
fi

if command -v systemctl >/dev/null 2>&1; then
    systemctl --user disable --now ai-pet-collector.service ai-pet-resets.timer ai-pet-resets.service >/dev/null 2>&1 || true
fi

python3 -B - "$purge" <<'PY'
import os
import shutil
import sys
from pathlib import Path

purge = sys.argv[1] == "1"
home = Path.home()
data_home = Path(os.environ.get("XDG_DATA_HOME") or home / ".local" / "share")
config_home = Path(os.environ.get("XDG_CONFIG_HOME") or home / ".config")
cache_home = Path(os.environ.get("XDG_CACHE_HOME") or home / ".cache")

unit_dir = config_home / "systemd" / "user"
for name in ("ai-pet-collector.service", "ai-pet-resets.service", "ai-pet-resets.timer"):
    (unit_dir / name).unlink(missing_ok=True)


def remove_managed(path: Path) -> None:
    if path.is_symlink():
        path.unlink()
    elif path.is_dir() and (path / ".ai-pet-installed").is_file():
        shutil.rmtree(path)
    elif path.exists():
        print(f"Skipping unmanaged path: {path}")


remove_managed(data_home / "gnome-shell" / "extensions" / "ai-pet@local")
remove_managed(data_home / "ai-pet" / "collector")

runtime_dir = data_home / "ai-pet"
if runtime_dir.is_dir() and not any(runtime_dir.iterdir()):
    runtime_dir.rmdir()

if purge:
    for path in (cache_home / "ai-pet", config_home / "ai-pet"):
        if path.is_dir():
            shutil.rmtree(path)
PY

if command -v systemctl >/dev/null 2>&1; then
    systemctl --user daemon-reload >/dev/null 2>&1 || true
fi

printf '%s\n' 'Uninstalled AI Pet.'
