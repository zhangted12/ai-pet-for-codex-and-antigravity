#!/bin/sh
set -eu

workspace=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd -P)

python3 -B - "$workspace" <<'PY'
import json
import os
import shutil
import sys
import tempfile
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
runtime = data_home / "ai-pet"
source = workspace / "extension" / extension.name
if extension.is_symlink():
    # The previous installer linked directly into the Git checkout.
    allowed = {source}
    if refresh_config.exists():
        previous = json.loads(refresh_config.read_text())["workspace"]
        allowed.add(Path(previous) / "extension" / extension.name)
    if extension.resolve() not in allowed:
        sys.exit(f"Existing extension symlink has a different target: {extension}")


def deploy(src, dest):
    marker = ".ai-pet-installed"
    if not dest.is_symlink() and dest.exists() and not (dest / marker).is_file():
        sys.exit(f"Refusing to replace unmanaged directory: {dest}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        staged = Path(tmp) / "new"
        shutil.copytree(src, staged, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        (staged / marker).touch()
        previous = Path(tmp) / "old"
        if dest.exists() or dest.is_symlink():
            dest.rename(previous)
        try:
            staged.rename(dest)
        except OSError:
            if previous.exists() or previous.is_symlink():
                previous.rename(dest)
            raise


deploy(source, extension)
deploy(workspace / "collector", runtime / "collector")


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
        template.replace("@WORKSPACE@", str(runtime).replace("%", "%%"))
        .replace("@PYTHON@", unit_arg(sys.executable))
        .replace("@COLLECTOR_ENV@", "\n".join(environment)),
        encoding="utf-8",
    )

refresh_config.parent.mkdir(parents=True, exist_ok=True)
refresh_config.write_text(json.dumps({
    "workspace": str(runtime), "python": sys.executable, "path": path, "agyBin": agy_bin,
}, ensure_ascii=False) + "\n", encoding="utf-8")
PY

systemctl --user daemon-reload
printf '%s\n' 'Installed AI Pet. See README.md for enable commands.'
