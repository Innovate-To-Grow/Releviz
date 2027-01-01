import time
from types import SimpleNamespace

from django.test import SimpleTestCase

from apps.scheduling.services.live.stream import sse, stream_deadline


class SseFrameTests(SimpleTestCase):
    def test_sse_frames_carry_the_event_name_and_json_payload(self):
        self.assertEqual(sse("ready", {"eventId": 7}), b'event: ready\ndata: {"eventId": 7}\n\n')
        self.assertEqual(sse("reconnect", {}), b"event: reconnect\ndata: {}\n\n")


class StreamDeadlineTests(SimpleTestCase):
    def test_deadline_prefers_token_expiry(self):
        auth = SimpleNamespace(payload={"exp": 1_000_060})
        before = time.monotonic()
        self.assertAlmostEqual(
            stream_deadline(auth, max_seconds=900, now=1_000_000) - before, 60, delta=0.5
        )

    def test_deadline_falls_back_to_the_cap_without_a_token(self):
        before = time.monotonic()
        self.assertAlmostEqual(stream_deadline(None, max_seconds=900) - before, 900, delta=0.5)
        # A token without an expiry claim behaves the same way.
        self.assertAlmostEqual(
            stream_deadline(SimpleNamespace(payload={}), max_seconds=900) - before,
            900,
            delta=0.5,
        )
        # A cap shorter than the token's remaining life wins.
        auth = SimpleNamespace(payload={"exp": 1_000_600})
        self.assertAlmostEqual(
            stream_deadline(auth, max_seconds=120, now=1_000_000) - before, 120, delta=0.5
        )

    def test_an_expired_token_ends_the_stream_at_once(self):
        auth = SimpleNamespace(payload={"exp": time.time() - 10})
        self.assertLessEqual(stream_deadline(auth, max_seconds=900), time.monotonic())
