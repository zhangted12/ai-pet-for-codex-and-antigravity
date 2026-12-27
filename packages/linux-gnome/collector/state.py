import json
import os
from datetime import UTC, datetime
from tempfile import NamedTemporaryFile


def timestamp():
    return datetime.now(UTC).isoformat(timespec="seconds")


def provider(id_, label, status, error=None, *, plan_type=None, windows=()):
    return {
        "id": id_,
        "label": label,
        "status": status,
        "error": error,
        "planType": plan_type,
        "windows": list(windows),
        "updatedAt": timestamp(),
    }


def window(id_, label, used, remaining, duration, resets_at):
    return {
        "id": id_,
        "label": label,
        "usedPercent": used,
        "remainingPercent": remaining,
        "windowDurationMins": duration,
        "resetsAt": resets_at,
    }


def write_state(path, providers):
    state = {"schemaVersion": 1, "updatedAt": timestamp(), "providers": providers}
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, prefix=".quota-", delete_on_close=False
    ) as temp:
        json.dump(state, temp, ensure_ascii=False, allow_nan=False)
        temp.write("\n")
        temp.close()
        os.replace(temp.name, path)
