"""Public reset announcements, deliberately separate from account quotas."""
import json
import re
import sys
import time
from datetime import datetime
from email.utils import parsedate_to_datetime
from http.client import HTTPException
from pathlib import Path
from urllib.request import Request, urlopen

from .state import write_state

CACHE = Path.home() / ".cache/ai-pet/resets.json"
DAY = 86400
WEEK = 7 * DAY
CODEX = "https://codexreset.today/reset-events.json"
NEXT = "https://nextreset.org/api/v1/status.json"
HISTORY = "https://geminireset.app/api/v1/resets.json"
LATEST = "https://geminireset.app/api/v1/latest"
RANK = "https://opentherank.com/antigravity-reset/"
ARCHIVES = {"codex": "https://nextreset.org/api/v1/events.json",
            "antigravity": "https://nextreset.org/api/v1/antigravity/events.json"}
AG_AUTHORS = {"_mohansolo", "_anshulr", "kevinhou22", "antigravity"}
EMPTY = dict(events=[], seen=[], initialized=False)


def fetch(url):
    request = Request(url, headers={"User-Agent": "AI-Pet/1.0 quota tracker"})
    with urlopen(request, timeout=10) as response:
        raw = response.read().decode()
    return raw if url == RANK else json.loads(raw)


def epoch(stamp):
    date = datetime.fromisoformat(stamp)
    if not date.tzinfo:
        raise ValueError("Missing reset timezone")
    return int(date.timestamp())


def event(stamp, url, summary, confidence, scope, stage, *, expected=None, until=None):
    post = re.fullmatch(r"https://(?:x|twitter)\.com/(\w+)/status/(\d+)", url)
    if not post or not isinstance(summary, str):
        raise ValueError("Invalid reset post or summary")
    published = epoch(stamp)
    at = epoch(expected) if expected else published
    return dict(id=post[2], posts=[post[2]], published_at=published, at=at, stage=stage,
                expires=epoch(until) if until else at + DAY, url=url, author="@" + post[1],
                summary=summary, confidence=confidence, scope=scope)


def codex(data):
    rows = []
    for e in data["events"]:
        if e["credit_kind"] != "cycle" or not e["published_at"] or not e["source_url"]:
            continue
        verified = e["confirmation_track"] == "official" and e["confidence"] == "high"
        expected = None
        if e["type"] == "upcoming-reset-announced":
            expected = e["announced_deadline_utc"]
            stage = "planned" if verified and expected else "pending"
        elif e["type"] == "public-social-confirmed" and verified:
            stage = "confirmed"
        else:
            continue
        rows.append(event(e["published_at"], e["source_url"], e["summary"], e["confidence"],
                          "cycle", stage, expected=expected))
    return rows


def next_reset(data):
    e = data["latestConfirmedGlobal"]
    if not e or e["lifecycle"] != "confirmed" or e["resetType"] != "automatic_global":
        return []
    stage = "confirmed" if e["verificationStatus"] == "primary_verified" else "pending"
    return [event(e["confirmedAt"], e["sourceUrl"], e["summary"]["zh"], e["verificationStatus"], "cycle", stage)]


def gemini(events):
    rows = []
    for e in events:
        if e["scope"] != "antigravity" or e["kind"] != "quota_reset":
            continue
        # announcedAt alone never proves completion. Require explicit past-tense evidence.
        done = re.search(r"\b(?:we have|we’ve|we've|we just) (?:also )?(?:already )?reset\b|\brolled out quota resets\b",
                         e["quote"], re.I)
        verified = e["author"].lstrip("@") in AG_AUTHORS
        # GeminiReset omits planScope when the announcement names no plan.
        scope = e["planScope"] if "planScope" in e else "unknown"
        rows.append(event(e["announcedAt"], e["source"], e["title"]["zh"], "tracker",
                          scope, "confirmed" if verified and done else "pending"))
    return rows


def archive(product, data):
    rows = []
    for e in data["events"]:
        if product == "codex":
            if e["resetType"] != "automatic_global":
                continue
            verified = e["verificationStatus"] == "primary_verified"
            url, summary, scope = e["sourceUrl"], e["summary"]["zh"], "cycle"
        else:
            if e["eventType"] != "extra_public_reset" or not e["modelScope"]["gemini"]:
                continue
            proof = e["evidence"][-1]
            verified = proof["author"] in AG_AUTHORS
            url, summary, scope = proof["sourceUrl"], proof["text"], e["affectedUsers"]
        life = e["lifecycle"]
        expected = e.get("expectedAt")  # Omitted for unscheduled events.
        if life == "confirmed" and verified and e["confirmedAt"]:
            stamp, stage, expected = e["confirmedAt"], "confirmed", None
        else:
            stamp = e.get("announcementAt") or e["evidence"][0]["publishedAt"]
            scheduled = verified and expected and life in ("announced", "scheduled", "planned")
            stage = "planned" if scheduled else "pending"
        row = event(stamp, url, summary, "primary_verified" if verified else "tracker", scope,
                    stage, expected=expected)
        if life == "rolling_out":
            row["rollingOut"] = True
        row["id"] = e["eventId"]
        row["posts"] = [p["sourceUrl"].split("/")[-1] for p in e["evidence"]]
        rows.append(row)
    if product == "codex":
        for signal in data["possibleSignals"]:
            if signal["resetType"] == "automatic_global":
                rows.append(event(signal["lastSupportingEvidenceAt"], signal["evidence"][0]["sourceUrl"],
                                  signal["summary"]["zh"], "possible", "cycle", "pending",
                                  until=signal["expiresAt"]))
    return rows


def rank(html):
    text = " ".join(re.sub(r"<[^>]*>", " ", html).split())
    match = re.search(r"Latest recorded reset: \w+, (\w+) (\d+), (\d{4}), (\d+:\d+) UTC", text)
    if not match:
        raise ValueError("Missing Antigravity reset date")
    date = parsedate_to_datetime(f"{match[2]} {match[1]} {match[3]} {match[4]} +0000")
    stamp = int(date.timestamp())
    return [dict(id=f"rank-{stamp}", posts=[], published_at=stamp, at=stamp, expires=stamp + DAY,
                 stage="pending", url=RANK, author=None, summary="Antigravity 配额重置",
                 confidence="tracker", scope="unknown")]


SOURCES = {
    "codex": [(CODEX, codex), (NEXT, next_reset)],
    "antigravity": [(HISTORY, lambda d: gemini(d["events"])),
                    (LATEST, lambda d: gemini([d["latest"]])), (RANK, rank)],
}


def collect(product):
    errors, sources, events = [], [], []
    # Read lifecycle evidence even when the ordinary tracker is healthy.
    for url, parse in [(ARCHIVES[product], lambda d: archive(product, d)), *SOURCES[product]]:
        try:
            rows = parse(fetch(url))
            if not rows:
                raise ValueError("Empty reset history")
        except (OSError, HTTPException, ValueError, KeyError, TypeError, IndexError) as exc:
            errors.append(f"{url}: {exc}")
            print(errors[-1], file=sys.stderr)
            continue
        sources.append(url)
        events.extend(rows)
        if url != ARCHIVES[product]:
            break
    return events, dict(sources=sources, errors=errors)


def phase(e, now):
    if e["stage"] == "confirmed" and e["at"] <= now < e["at"] + DAY:
        return "just_reset_24h"
    if e["stage"] == "planned" and e["published_at"] <= now < e["at"] <= now + WEEK:
        return "upcoming_7d"
    if e["stage"] == "planned" and e["at"] > now + WEEK:
        return "normal"
    return "pending"


def update(previous, events, status, now):
    # Link the announcement and confirmation posts to the same NextReset event.
    rows = previous["events"] + events
    aliases = {post: e["id"] for e in rows if e["id"] not in e["posts"] for post in e["posts"]}
    merged = {}
    for e in rows:
        # A future publication cannot serve as proof, even if we subsequently go offline.
        if e["published_at"] > now:
            e = dict(e, stage="pending")
        key = aliases.get(e["id"], e["id"])
        prior = merged.get(key)
        if prior and prior["stage"] == "confirmed" and e["stage"] != "confirmed":
            continue
        if prior and e["id"] != key and (prior["stage"] == "confirmed" or e["stage"] != "confirmed"):
            continue
        if prior and e["id"] != key:
            e = dict(e, posts=prior["posts"])
        merged[key] = dict(e, id=key)
    minutes = {e["at"] // 60 for e in merged.values() if e["url"] != RANK}
    active = [dict(e, phase=phase(e, now)) for e in merged.values()
              if now < e["expires"] and (e["url"] != RANK or e["at"] // 60 not in minutes)]
    active.sort(key=lambda e: e["at"] if e["stage"] == "planned" else -e["at"])
    seen = set(previous["seen"])
    retained, new = set(), []
    for e in active:
        for mode in ("upcoming_7d", "just_reset_24h"):
            keys = {f"{i}:{mode}" for i in [e["id"], *e["posts"]]}
            if e["phase"] == mode:
                if previous["initialized"] and not keys & seen:
                    new.append(e)
                seen.update(keys)
            retained.update(keys & seen)
    modes = {e["phase"] for e in active}
    state = "upcoming_7d" if "upcoming_7d" in modes else "just_reset_24h" if "just_reset_24h" in modes else "normal"
    return dict(state=state, events=active, seen=sorted(retained), new_events=new,
                initialized=previous["initialized"] or bool(status["sources"]), source_status=status)


def _load_cache():
    if not CACHE.exists():
        return {}
    try:
        data = json.loads(CACHE.read_text(encoding="utf-8"))
        providers = data["providers"]
        return providers if isinstance(providers, dict) else {}
    except (OSError, json.JSONDecodeError, KeyError, TypeError) as exc:
        print(f"Ignoring corrupt reset cache {CACHE}: {exc}", file=sys.stderr)
        return {}


def main():
    previous = _load_cache()
    results = {product: collect(product) for product in SOURCES}
    now = int(time.time())
    providers = {}
    for product in SOURCES:
        # The old seven-day cache has no lifecycle evidence. Rebaseline silently.
        prev = previous.get(product)
        old = prev if isinstance(prev, dict) and "events" in prev else EMPTY
        providers[product] = update(old, *results[product], now)
    write_state(CACHE, providers)


if __name__ == "__main__":
    main()
