#!/bin/sh
set -eu

workspace=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd -P)

python3 -B - "$workspace" <<'PY'
import json
import os
import sys
from pathlib import Path

workspace = Path(sys.argv[1])
if sys.version_info < (3, 14):
    sys.exit("AI Pet needs Python 3.14 or later")

home = Path.home()
data_home = Path(os.environ.get("XDG_DATA_HOME") or home / ".local" / "share")
config_home = Path(os.environ.get("XDG_CONFIG_HOME") or home / ".config")
extension = data_home / "gnome-shell" / "extensions" / "ai-pet@local"
unit = config_home / "systemd" / "user" / "ai-pet-collector.service"
refresh_config = home / ".config" / "ai-pet" / "collector.json"
target = workspace / "extension" / extension.name

if extension.is_symlink():
    if extension.resolve() != target:
        sys.exit(f"Existing extension symlink has a different target: {extension}")
elif extension.exists():
    sys.exit(f"Existing extension directory: {extension}")
else:
    extension.parent.mkdir(parents=True, exist_ok=True)
    extension.symlink_to(target, target_is_directory=True)


def unit_arg(value):
    return json.dumps(value.replace("%", "%%"), ensure_ascii=False)


path = os.environ["PATH"]
agy_bin = os.environ.get("AGY_BIN")
environment = ["Environment=" + unit_arg("PATH=" + path)]
if agy_bin is not None:
    environment.append("Environment=" + unit_arg("AGY_BIN=" + agy_bin))

unit.parent.mkdir(parents=True, exist_ok=True)
for name in (unit.name, "ai-pet-resets.service", "ai-pet-resets.timer"):
    template = (workspace / "systemd" / name).read_text(encoding="utf-8")
    (unit.parent / name).write_text(
        template.replace("@WORKSPACE@", str(workspace).replace("%", "%%"))
        .replace("@PYTHON@", unit_arg(sys.executable))
        .replace("@COLLECTOR_ENV@", "\n".join(environment)),
        encoding="utf-8",
    )

refresh_config.parent.mkdir(parents=True, exist_ok=True)
refresh_config.write_text(json.dumps({
    "workspace": str(workspace), "python": sys.executable, "path": path, "agyBin": agy_bin,
}, ensure_ascii=False) + "\n", encoding="utf-8")
PY

systemctl --user daemon-reload
printf '%s\n' 'Installed AI Pet. See README.md for enable commands.'
