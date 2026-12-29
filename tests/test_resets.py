import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from collector import resets as r

POST = "https://x.com/thsottiaux/status/123"
TIME = "2026-12-19T22:21:11Z"
NOW = 1797718871
CODEX = dict(published_at=TIME, source_url=POST, summary="Back to 100%", confidence="high",
             type="public-social-confirmed", confirmation_track="official", credit_kind="cycle")
GEMINI = dict(announcedAt=TIME, source="https://x.com/_mohansolo/status/124",
              scope="antigravity", kind="quota_reset", title={"zh": "重置"}, planScope="paid",
              author="@_mohansolo", quote="Resetting Gemini quota")
NEXT = dict(lifecycle="confirmed", resetType="automatic_global", eventId="global-1",
            confirmedAt=TIME, sourceUrl=POST, summary={"zh": "已确认"}, verificationStatus="primary_verified",
            evidence=[dict(sourceUrl=POST)])
PLAN = dict(NEXT, lifecycle="announced", announcementAt="2026-12-18T22:21:11Z",
            confirmedAt=None, expectedAt=TIME)
STATUS = dict(sources=[r.CODEX], errors=[])
READY = dict(r.EMPTY, initialized=True)


def feed(*events):
    return r.archive("codex", dict(events=events, possibleSignals=[]))


class ResetTests(unittest.TestCase):
    def test_nextreset_confirmation_note_links_original_without_celebrating(self):
        note = "https://nextreset.org/codex-reset-20261229.txt"
        evidence = [dict(role="announcement", sourceUrl=POST), dict(role="confirmation", sourceUrl=note)]
        rows = feed(dict(NEXT, sourceUrl=note, evidence=evidence))
        state = r.update(READY, rows, STATUS, NOW)
        self.assertEqual(state["events"][0]["url"], POST)
        self.assertEqual(state["events"][0]["phase"], "pending")
        self.assertFalse(state["new_events"])

    def test_codex_filters_and_backup(self):
        events = r.codex(dict(events=[CODEX, dict(CODEX, credit_kind="banked"),
            dict(CODEX, published_at=None), dict(CODEX, confirmation_track="community_unconfirmed")]))
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["author"], "@thsottiaux")
        self.assertEqual(events[0]["published_at"], NOW)
        with patch.object(r, "fetch", side_effect=[TimeoutError("offline"), {}, dict(latestConfirmedGlobal=NEXT)]):
            backup, status = r.collect("codex")
        self.assertEqual(status["sources"], [r.NEXT])
        self.assertEqual(backup[0]["id"], events[0]["id"])
        with self.assertRaises(ValueError):
            r.codex(dict(events=[dict(CODEX, source_url="file:///tmp/untrusted")]))

    def test_gemini_history_and_latest(self):
        data = [GEMINI, dict(GEMINI, scope="gemini-api"), dict(GEMINI, kind="policy_change")]
        with patch.object(r, "fetch", side_effect=[{}, {"events": data}]):
            events, status = r.collect("antigravity")
        self.assertEqual(status["sources"], [r.HISTORY])
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["scope"], "paid")
        self.assertEqual(events[0]["stage"], "pending")
        with patch.object(r, "fetch", side_effect=[{}, {}, {"latest": GEMINI}]):
            self.assertEqual(r.collect("antigravity")[0], events)
        ag = dict(eventType="extra_public_reset", eventId="ag", modelScope={"gemini": True},
                  affectedUsers="all_users", lifecycle="announced", expectedAt=TIME, announcementAt=TIME,
                  evidence=[dict(sourceUrl=GEMINI["source"], author="_mohansolo", text="reset")])
        self.assertEqual(r.archive("antigravity", dict(events=[ag]))[0]["stage"], "planned")
        ag.update(lifecycle="confirmed", confirmedAt=TIME)
        self.assertEqual(r.archive("antigravity", dict(events=[ag]))[0]["stage"], "confirmed")

    def test_gemini_rolling_out_without_plan(self):
        current = dict(GEMINI, quote="Santa is in town with gifts, resetting Gemini quota on Antigravity")
        del current["planScope"]
        ag = dict(eventType="extra_public_reset", eventId="antigravity-124", modelScope={"gemini": True},
                  affectedUsers="unknown", lifecycle="rolling_out", expectedAt=None, announcementAt=TIME,
                  confirmedAt=None, evidence=[dict(sourceUrl=current["source"], author="_mohansolo",
                                                   text=current["quote"])])
        rows = r.archive("antigravity", dict(events=[ag]))
        self.assertEqual(r.gemini([current])[0]["scope"], "unknown")
        state = r.update(READY, rows + r.gemini([current]), STATUS, NOW)
        self.assertEqual([e["phase"] for e in state["events"]], ["pending"])
        self.assertTrue(state["events"][0]["rollingOut"])
        self.assertFalse(state["new_events"])
        ag.update(lifecycle="confirmed", confirmedAt=TIME)
        confirmed = r.archive("antigravity", dict(events=[ag]))
        for combined in [confirmed + r.gemini([current]), r.gemini([current]) + confirmed]:
            updated = r.update(state, combined, STATUS, NOW)
            self.assertEqual(updated["state"], "normal")
            self.assertEqual([e["stage"] for e in updated["events"]], ["confirmed"])
            self.assertFalse(updated["new_events"])

    def test_rank_only_pending(self):
        html = "<p>Latest recorded reset: <strong>Sat, Dec 19, 2026, 22:21 UTC</strong></p>"
        with patch.object(r, "fetch", side_effect=[{}, {}, {}, html]):
            events, status = r.collect("antigravity")
        self.assertEqual(status["sources"], [r.RANK])
        state = r.update(READY, events, status, NOW)
        self.assertFalse(state["new_events"])
        restored = r.update(state, r.gemini([GEMINI]), STATUS, NOW + 300)
        self.assertEqual(len(restored["events"]), 1)
        self.assertEqual(restored["events"][0]["id"], "124")
        with self.assertRaises(ValueError):
            r.rank("Access denied")

    def test_baseline_expiry_and_outage(self):
        with patch.object(r, "fetch", side_effect=OSError("unreachable")):
            failed = r.collect("codex")
        state = r.update(r.EMPTY, *failed, NOW - 10)
        self.assertFalse(state["initialized"])
        state = r.update(state, feed(NEXT), STATUS, NOW)
        self.assertFalse(state["new_events"])
        state = r.update(state, *failed, NOW + r.DAY - 1)
        self.assertEqual(state["state"], "normal")
        self.assertEqual(state["events"][0]["phase"], "pending")
        state = r.update(state, *failed, NOW + r.DAY)
        self.assertEqual(state["state"], "normal")
        self.assertFalse(state["events"])

    def test_unverified_and_unknown(self):
        for e in [dict(PLAN, verificationStatus="unverified"), dict(PLAN, expectedAt=None)]:
            state = r.update(READY, feed(e), STATUS, NOW - 10)
            self.assertEqual(state["events"][0]["phase"], "pending")
            self.assertFalse(state["new_events"])
        self.assertEqual(feed(dict(NEXT, resetType="banked")), [])
        hint = dict(CODEX, type="upcoming-reset-announced", announced_deadline_utc=TIME,
                    confirmation_track="community_unconfirmed")
        self.assertEqual(r.codex(dict(events=[hint]))[0]["stage"], "pending")
        signal = dict(resetType="automatic_global", lastSupportingEvidenceAt=TIME,
                      expiresAt="2026-12-20T22:21:11Z", evidence=NEXT["evidence"], summary=NEXT["summary"])
        rows = r.archive("codex", dict(events=[], possibleSignals=[signal]))
        self.assertFalse(r.update(READY, rows, STATUS, NOW)["new_events"])

    def test_future_confirmation_needs_fresh_evidence(self):
        state = r.update(READY, feed(NEXT), STATUS, NOW - 60)
        self.assertEqual(state["events"][0]["phase"], "normal")
        offline = r.update(state, [], dict(sources=[], errors=["timeout"]), NOW)
        self.assertEqual(offline["state"], "normal")
        self.assertFalse(offline["new_events"])
        refreshed = r.update(offline, feed(NEXT), STATUS, NOW)
        self.assertEqual(refreshed["events"][0]["stage"], "confirmed")
        self.assertFalse(refreshed["new_events"])

    def test_different_post_ids_same_event(self):
        plan = feed(PLAN)
        state = r.update(READY, plan, STATUS, NOW - 1)
        other = "https://x.com/thsottiaux/status/456"
        evidence = [dict(sourceUrl=POST), dict(sourceUrl=other)]
        confirmed = feed(dict(NEXT, evidence=evidence, sourceUrl=other))
        first = r.update(state, r.codex(dict(events=[dict(CODEX, source_url=other)])), STATUS, NOW)
        self.assertFalse(first["new_events"])
        merged = r.update(first, confirmed, STATUS, NOW + 300)
        self.assertEqual(len(merged["events"]), 1)
        self.assertFalse(merged["new_events"])

    def test_window_transitions_and_cross_source(self):
        plan = feed(dict(PLAN, announcementAt="2026-12-01T00:00:00Z"))
        state = r.update(READY, plan, STATUS, NOW - r.WEEK - 1)
        self.assertEqual(state["state"], "normal")
        state = r.update(state, plan, STATUS, NOW - r.WEEK)
        self.assertEqual(state["new_events"][0]["phase"], "upcoming_7d")
        state = r.update(state, plan, STATUS, NOW - 1)
        self.assertFalse(state["new_events"])
        state = r.update(state, [], STATUS, NOW)
        self.assertEqual(state["events"][0]["phase"], "pending")
        self.assertFalse(state["new_events"])
        combined = feed(NEXT) + r.codex(dict(events=[CODEX]))
        state = r.update(state, combined, STATUS, NOW + 60)
        self.assertFalse(state["new_events"])
        self.assertEqual(state["state"], "normal")
        self.assertFalse(r.update(state, combined, STATUS, NOW + 300)["new_events"])

    def test_persistence(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(r, "CACHE", Path(folder) / "resets.json"):
            with patch.object(r, "collect", return_value=(feed(PLAN), STATUS)), patch.object(r.time, "time", return_value=NOW - 60):
                r.main()
            with patch.object(r, "collect", return_value=(feed(NEXT), STATUS)), patch.object(r.time, "time", return_value=NOW):
                r.main()
                data = json.loads(r.CACHE.read_text())["providers"]["codex"]
                self.assertFalse(data["new_events"])
                self.assertEqual(data["events"][0]["stage"], "confirmed")
                self.assertEqual(data["events"][0]["phase"], "pending")
                r.main()
                self.assertEqual(json.loads(r.CACHE.read_text())["providers"]["codex"]["new_events"], [])
