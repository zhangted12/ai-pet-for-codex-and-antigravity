import unittest
from unittest.mock import patch

from collector.providers import codex

NOW = 1798076661
LIMIT = NOW + 72 * 3600


def card(expiry):
    return {"status": "available", "expiresAt": expiry, "id": "not-for-cache"}


class ResetCardTests(unittest.TestCase):
    def test_multiple_expired_sort_and_boundary(self):
        rows = [card(LIMIT + 1), card(NOW), card(LIMIT), card(NOW - 1),
                dict(card(NOW + 1), status="consumed")]
        result = codex._reset_cards(dict(availableCount=5, credits=rows), NOW)
        self.assertEqual(result, dict(count=2, nearestExpiresAt=LIMIT, expiringSoon=True,
                                      expirations=[LIMIT, LIMIT + 1]))
        result = codex._reset_cards(dict(availableCount=1, credits=[card(LIMIT + 1)]), NOW)
        self.assertFalse(result["expiringSoon"])
        self.assertEqual(result["count"], 1)

    def test_missing_malformed_and_expired(self):
        for raw in [None, {}, {"availableCount": True}, {"availableCount": "1"},
                    dict(availableCount=1, credits="bad"), dict(availableCount=1, credits=[{}]),
                    dict(availableCount=1, credits=[card("tomorrow")]),
                    dict(availableCount=1, credits=[card(NOW)])]:
            with self.subTest(raw=raw):
                self.assertEqual(codex._reset_cards(raw, NOW), dict(count=0, nearestExpiresAt=None,
                                                                    expiringSoon=False, expirations=[]))

    def test_count_only_partial_and_undated(self):
        for details in [None, [card(None)]]:
            result = codex._reset_cards(dict(availableCount=2, credits=details), NOW)
            self.assertEqual(result["count"], 2)
            self.assertIsNone(result["nearestExpiresAt"])
            self.assertFalse(result["expiringSoon"])
        result = codex._reset_cards(dict(availableCount=3, credits=[card(LIMIT)]), NOW)
        self.assertEqual(result["count"], 3)
        self.assertEqual(result["nearestExpiresAt"], LIMIT)

    def test_collect_keeps_both_windows(self):
        window = dict(usedPercent=20, windowDurationMins=300, resetsAt=LIMIT)
        snapshot = dict(primary=window, secondary=dict(window, windowDurationMins=10080))
        for extra in [{}, {"rateLimitResetCredits": {"availableCount": 1, "credits": [None]}}]:
            with patch.object(codex.subprocess, "Popen"), patch.object(codex, "_stop"), \
                    patch.object(codex, "_rate_limits", return_value=dict(rateLimits=snapshot, **extra)) as rpc:
                result = codex.collect()
                rpc.assert_called_once()
                self.assertEqual(result["resetCards"]["count"], 0)
                self.assertEqual([w["remainingPercent"] for w in result["windows"]], [80, 80])
