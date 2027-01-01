import json
import time

from django.test import override_settings

from apps.scheduling.services.live.broker import get_broker
from apps.scheduling.services.live.stream import sse
from apps.scheduling.tests.live_access.fixtures import EventStreamViewCase, StreamSpy, postgres


class SubscriptionTests(EventStreamViewCase):
    @override_settings(LIVE_STREAM_MAX_SUBSCRIBERS=1)
    async def test_the_subscriber_cap_answers_204_with_a_short_retry(self):
        async with self.open_stream() as response:
            content = response.streaming_content
            await anext(content)
            self.assertEqual(get_broker().subscriber_count, 1)

            with postgres():
                refused = await self.organizer_stream_request()

            self.assertDeclined(refused, reason="Live updates are busy", retry_after="60")
            # The stream that was already open is not affected.
            self.assertEqual(await anext(content), sse("ready", {"eventId": self.event.pk}))
            self.assertEqual(get_broker().subscriber_count, 1)

    @override_settings(
        LIVE_STREAM_HEARTBEAT_SECONDS=7,
        LIVE_STREAM_COALESCE_SECONDS=0.1,
        LIVE_STREAM_MIN_INTERVAL_SECONDS=1.5,
    )
    async def test_stream_headers_and_first_frames(self):
        spy = StreamSpy()
        async with self.open_stream(spy) as response:
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Content-Type"], "text/event-stream")
            self.assertEqual(response["X-Accel-Buffering"], "no")
            self.assertIn("no-store", response["Cache-Control"])
            self.assertIn("Authorization", response["Vary"])
            # The body subscribes when the server starts sending it, not when
            # the view returns.
            self.assertEqual(get_broker().subscriber_count, 0)

            content = response.streaming_content
            self.assertEqual(await anext(content), b"retry: 2000\n\n")
            self.assertEqual(await anext(content), sse("ready", {"eventId": self.event.pk}))
            self.assertEqual(get_broker().subscriber_count, 1)

            [(args, kwargs)] = spy.calls
            self.assertEqual(args, (self.event.pk,))
            self.assertEqual(kwargs["heartbeat"], 7)
            self.assertEqual(kwargs["coalesce"], 0.1)
            self.assertEqual(kwargs["min_interval"], 1.5)
            # The ten-minute access token, not the fifteen-minute cap, sets
            # the deadline, so the stream never outlives its credential.
            self.assertAlmostEqual(kwargs["deadline"] - time.monotonic(), 10 * 60, delta=5)
        self.assertEqual(get_broker().subscriber_count, 0)

    @override_settings(LIVE_STREAM_HEARTBEAT_SECONDS=0.05, LIVE_STREAM_COALESCE_SECONDS=0)
    async def test_a_changed_frame_follows_a_published_change(self):
        async with self.open_stream() as response:
            content = response.streaming_content
            await anext(content)
            await anext(content)

            get_broker().publish(self.event.pk)
            frame = await anext(content)

            self.assertTrue(frame.startswith(b"event: changed\ndata: "))
            self.assertIn("at", json.loads(frame.split(b"data: ", 1)[1]))

    @override_settings(LIVE_STREAM_HEARTBEAT_SECONDS=0.01)
    async def test_a_ping_keeps_a_quiet_stream_open(self):
        async with self.open_stream() as response:
            content = response.streaming_content
            await anext(content)
            await anext(content)
            self.assertEqual(await anext(content), b": ping\n\n")
