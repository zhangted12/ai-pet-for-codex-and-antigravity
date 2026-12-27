import json
import subprocess
from selectors import DefaultSelector, EVENT_READ
from time import monotonic, time

from ..state import provider, window

ID = "codex"
LABEL = "Codex"
RPC_TIMEOUT = 12


class RpcError(Exception):
    pass


def _send(stream, message):
    stream.write(json.dumps(message).encode("utf-8") + b"\n")
    stream.flush()


def _read_result(stdout, selector, buffer, request_id, method):
    deadline = monotonic() + RPC_TIMEOUT
    while monotonic() < deadline:
        newline = buffer.find(b"\n")
        if newline < 0:
            if not selector.select(max(0, deadline - monotonic())):
                break
            chunk = stdout.read(65536)
            if not chunk:
                raise RpcError(f"{method}: app-server closed stdout")
            buffer.extend(chunk)
            continue

        message = json.loads(buffer[:newline])
        del buffer[:newline + 1]
        if not isinstance(message, dict):
            raise RpcError(f"{method}: expected a JSON-RPC object")
        if isinstance(message.get("method"), str) and "id" not in message:
            continue  # Unsolicited server notification.
        if message.get("id") != request_id or ("result" in message) == ("error" in message):
            raise RpcError(f"{method}: unexpected JSON-RPC response")
        if "error" in message:
            error = message["error"]
            raise RpcError(f"{method}: RPC {error['code']}: {error['message']}")
        result = message["result"]
        if not isinstance(result, dict):
            raise RpcError(f"{method}: expected an object result")
        return result

    raise RpcError(f"{method}: timed out after {RPC_TIMEOUT}s")


def _rate_limits(process):
    assert process.stdin is not None and process.stdout is not None
    with DefaultSelector() as selector:
        selector.register(process.stdout, EVENT_READ)
        buffer = bytearray()
        # Codex uses JSON-RPC 2.0 envelopes without the jsonrpc member on the wire.
        _send(process.stdin, {
            "id": 1, "method": "initialize",
            "params": {"clientInfo": {"name": "ai-pet", "version": "0.1.0"}},
        })
        _read_result(process.stdout, selector, buffer, 1, "initialize")
        _send(process.stdin, {"method": "initialized"})
        method = "account/rateLimits/read"
        _send(process.stdin, {"id": 2, "method": method})
        return _read_result(process.stdout, selector, buffer, 2, method)


def _reset_cards(raw, now):
    empty = dict(count=0, nearestExpiresAt=None, expiringSoon=False, expirations=[])
    if not isinstance(raw, dict) or type(raw.get("availableCount")) is not int or raw["availableCount"] <= 0:
        return empty
    count = raw["availableCount"]
    details = raw.get("credits")  # The server may return only the count or cap the rows.
    expirations = []
    if details is not None:
        if not isinstance(details, list):
            return empty
        valid = 0
        for card in details:
            if not isinstance(card, dict) or not isinstance(card.get("status"), str) or "expiresAt" not in card:
                return empty
            if card["status"] != "available":
                continue
            expiry = card["expiresAt"]
            if expiry is not None:
                if type(expiry) is not int or not 0 <= expiry <= 253402300799:
                    return empty
                if expiry <= now:
                    continue
                expirations.append(expiry)
            valid += 1
        count = min(count, valid + max(0, count - len(details)))
    expirations = sorted(expirations)[:count]
    nearest = expirations[0] if expirations else None
    return dict(count=count, nearestExpiresAt=nearest, expirations=expirations,
                expiringSoon=nearest is not None and nearest - now <= 72 * 3600)


def _stop(process):
    try:
        process.stdin.close()
        try:
            process.wait(timeout=0.5)
        except subprocess.TimeoutExpired:
            process.terminate()
            process.wait(timeout=1)
    except subprocess.TimeoutExpired:
        pass  # The finally block escalates an unresponsive server to SIGKILL.
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=1)


def _normalize(snapshot):
    plan = snapshot.get("planType")  # Optional in the app-server response.
    if plan is not None and not isinstance(plan, str):
        raise ValueError("invalid planType")

    windows = []
    for id_, label in (("primary", "Primary"), ("secondary", "Secondary")):
        raw = snapshot.get(id_)
        if raw is None:
            continue
        used = raw["usedPercent"]
        duration = raw["windowDurationMins"]
        resets_at = raw["resetsAt"]
        if type(used) not in (int, float) or not 0 <= used <= 100:
            raise ValueError(f"invalid {id_}.usedPercent")
        if duration is not None and (type(duration) is not int or duration <= 0):
            raise ValueError(f"invalid {id_}.windowDurationMins")
        if resets_at is not None and (type(resets_at) is not int or resets_at < 0):
            raise ValueError(f"invalid {id_}.resetsAt")
        windows.append(window(id_, label, used, round(100 - used, 4), duration, resets_at))
    return plan, windows


def collect():
    try:
        with subprocess.Popen(
            ["codex", "app-server", "--listen", "stdio://"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0,
        ) as process:
            try:
                result = _rate_limits(process)
            finally:
                _stop(process)
        snapshot = result["rateLimits"]
        if not isinstance(snapshot, dict):
            raise ValueError("expected an object for rateLimits")
        plan, windows = _normalize(snapshot)
    except FileNotFoundError:
        return provider(ID, LABEL, "unavailable", "codex CLI is not in PATH")
    except (OSError, TypeError, KeyError, ValueError, RpcError, subprocess.TimeoutExpired) as error:
        return provider(ID, LABEL, "error", f"Codex app-server: {error}")

    entry = provider(ID, LABEL, "ok", plan_type=plan, windows=windows)
    entry["resetCards"] = _reset_cards(result.get("rateLimitResetCredits"), time())
    return entry
