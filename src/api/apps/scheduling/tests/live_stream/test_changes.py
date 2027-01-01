import asyncio
import json
import time
from contextlib import aclosing
from datetime import datetime
from unittest.mock import patch

from apps.scheduling.services.live import stream as stream_module
from apps.scheduling.services.live.stream import event_changes
from apps.scheduling.tests.live_stream.fixtures import StreamTestCase


class EventChangesTests(StreamTestCase):
    async def test_first_frames_are_retry_and_ready(self):
        async with aclosing(self.frames()) as frames:
            self.assertEqual(await anext(frames), b"retry: 2000\n\n")
            self.assertEqual(await anext(frames), b'event: ready\ndata: {"eventId": 7}\n\n')
            self.assertEqual(self.broker.subscriber_count, 1)

    async def test_changed_frame_after_publish_coalesces_bursts(self):
        async with aclosing(self.frames(heartbeat=0.05, coalesce=0.05)) as frames:
            await anext(frames)
            await anext(frames)

            self.broker.publish(7)
            self.broker.publish(7)
            pending = asyncio.ensure_future(anext(frames))
            # A change that lands inside the coalescing pause joins the burst.
            await asyncio.sleep(0.01)
            self.broker.publish(7)
            frame = await pending

            self.assertTrue(frame.startswith(b"event: changed\ndata: "))
            payload = json.loads(frame.split(b"data: ", 1)[1])
            self.assertEqual(datetime.fromisoformat(payload["at"]).utcoffset().total_seconds(), 0)
            # The burst produced one frame and the stream is quiet again.
            self.assertEqual(await anext(frames), b": ping\n\n")

    async def test_ping_on_heartbeat_timeout(self):
        async with aclosing(self.frames(heartbeat=0.01)) as frames:
            await anext(frames)
            await anext(frames)
            self.assertEqual(await anext(frames), b": ping\n\n")
            # A change after a ping still gets its own frame.
            self.broker.publish(7)
            self.assertTrue((await anext(frames)).startswith(b"event: changed\n"))

    async def test_reconnect_frame_at_the_deadline(self):
        async with aclosing(self.frames(deadline=time.monotonic() + 0.05, heartbeat=10)) as frames:
            collected = [frame async for frame in frames]

        self.assertEqual(collected[0], b"retry: 2000\n\n")
        self.assertEqual(collected[1], b'event: ready\ndata: {"eventId": 7}\n\n')
        # The wait is capped at the time left, so the heartbeat never
        # outlives the deadline.
        self.assertGreaterEqual(len(collected), 4)
        self.assertEqual(set(collected[2:-1]), {b": ping\n\n"})
        self.assertEqual(collected[-1], b"event: reconnect\ndata: {}\n\n")
        self.assertEqual(self.broker.subscriber_count, 0)

    async def test_a_deadline_already_past_reconnects_without_waiting(self):
        async with aclosing(self.frames(deadline=time.monotonic() - 1)) as frames:
            collected = [frame async for frame in frames]

        self.assertEqual(
            collected,
            [
                b"retry: 2000\n\n",
                b'event: ready\ndata: {"eventId": 7}\n\n',
                b"event: reconnect\ndata: {}\n\n",
            ],
        )

    async def test_unsubscribes_when_closed(self):
        frames = self.frames()
        async with aclosing(frames):
            await anext(frames)
            self.assertEqual(self.broker.subscriber_count, 1)
        self.assertEqual(self.broker.subscriber_count, 0)

    async def test_uses_the_shared_broker_by_default(self):
        with patch.object(stream_module, "get_broker", return_value=self.broker):
            stream = event_changes(
                7, deadline=time.monotonic() + 60, heartbeat=5, coalesce=0, min_interval=0
            )
            async with aclosing(stream) as frames:
                await anext(frames)
                self.assertEqual(self.broker.subscriber_count, 1)
        self.assertEqual(self.broker.subscriber_count, 0)
