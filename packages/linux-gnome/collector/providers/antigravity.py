import json
import os
import subprocess
from datetime import datetime

from ..state import provider, window

ID = "antigravity"
LABEL = "Antigravity"
TIMEOUT = 15
DURATION_MINUTES = {"5h": 300, "weekly": 10080}


def _normalize(payload):
    if payload["status"] != "SUCCESS":
        raise ValueError(payload.get("response") or f"status {payload['status']}")
    groups = payload["command"]["data"]["groups"]
    if not isinstance(groups, list):
        raise ValueError("expected a list of model groups")

    windows = []
    for group in groups:
        name = group["name"]
        buckets = group["buckets"]
        if not isinstance(name, str) or not isinstance(buckets, list):
            raise ValueError("invalid model group name or buckets")
        for bucket in buckets:
            id_, label, period = bucket["id"], bucket["name"], bucket["window"]
            if not all(isinstance(value, str) for value in (id_, label, period)):
                raise ValueError("invalid quota bucket id, name or window")

            # Count-based and unavailable quotas have no remaining_fraction.
            remaining = used = None
            if "remaining_fraction" in bucket:
                fraction = bucket["remaining_fraction"]
                if type(fraction) not in (float, int) or not 0 <= fraction <= 1:
                    raise ValueError(f"invalid {id_}.remaining_fraction")
                remaining = round(fraction * 100, 4)
                used = round(100 - remaining, 4)

            resets_at = None
            if bucket.get("reset_time") is not None:
                reset = datetime.fromisoformat(bucket["reset_time"])
                if reset.tzinfo is None:
                    raise ValueError(f"{id_}.reset_time has no timezone")
                resets_at = int(reset.timestamp())

            windows.append(window(
                id_, f"{name} · {label}", used, remaining,
                DURATION_MINUTES.get(period), resets_at,
            ))
    return windows


def collect():
    binary = os.environ.get("AGY_BIN", "agy")
    try:
        result = subprocess.run(
            [binary, "usage", "--json"], stdin=subprocess.DEVNULL,
            capture_output=True, text=True, encoding="utf-8", timeout=TIMEOUT,
        )
        if result.returncode:
            detail = result.stderr.strip() or result.stdout.strip()
            raise ValueError(f"exit {result.returncode}" + (f": {detail}" if detail else ""))
        windows = _normalize(json.loads(result.stdout))
    except FileNotFoundError:
        message = "agy CLI is not in PATH" if binary == "agy" else f"agy CLI not found at AGY_BIN={binary}"
        return provider(ID, LABEL, "unavailable", message)
    except subprocess.TimeoutExpired:
        return provider(ID, LABEL, "error", f"agy usage --json timed out after {TIMEOUT}s")
    except (OSError, TypeError, KeyError, ValueError, OverflowError) as error:
        return provider(ID, LABEL, "error", f"agy usage --json: {error}")

    return provider(ID, LABEL, "ok", windows=windows)
