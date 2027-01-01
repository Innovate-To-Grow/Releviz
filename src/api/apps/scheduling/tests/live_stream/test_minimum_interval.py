import asyncio
import time
from contextlib import aclosing
from itertools import pairwise

from apps.scheduling.tests.live_stream.fixtures import StreamTestCase


class EventChangesMinimumIntervalTests(StreamTestCase):
    """Spacing between ``changed`` frames, with real but short intervals.

    Scheduling delays only ever make a hold longer, so the lower bounds on the
    gaps between frames allow a few milliseconds for timer rounding and the
    upper bounds are loose enough for a slow runner.
    """

    MIN_INTERVAL = 0.2
    SLACK = 0.01

    def spaced(self, **overrides):
        return self.frames(**{"min_interval": self.MIN_INTERVAL, "heartbeat": 0.5, **overrides})

    async def test_the_first_change_after_ready_waits_only_for_the_coalescing_pause(self):
        async with aclosing(self.spaced(min_interval=30)) as frames:
            await self.skip_opening(frames)
            self.broker.publish(7)
            # Measuring the interval from ``ready`` would hold this frame for
            # thirty seconds.
            frame = await asyncio.wait_for(anext(frames), 2)

        self.assertTrue(frame.startswith(b"event: changed\n"))

    async def test_a_burst_after_a_frame_becomes_one_frame_after_the_minimum_interval(self):
        async with aclosing(self.spaced()) as frames:
            await self.skip_opening(frames)
            self.broker.publish(7)
            self.assertTrue((await anext(frames)).startswith(b"event: changed\n"))
            first_sent = time.monotonic()

            self.broker.publish(7)
            self.broker.publish(7)
            pending = asyncio.ensure_future(anext(frames))
            await asyncio.sleep(0.05)
            self.broker.publish(7)
            frame = await pending
            gap = time.monotonic() - first_sent

            self.assertTrue(frame.startswith(b"event: changed\n"))
            self.assertGreaterEqual(gap, self.MIN_INTERVAL - self.SLACK)
            # Every change of the burst rode in that one frame.
            self.assertEqual(await anext(frames), b": ping\n\n")

    async def test_a_change_while_a_frame_is_held_goes_out_in_exactly_that_frame(self):
        async with aclosing(self.spaced()) as frames:
            await self.skip_opening(frames)
            self.broker.publish(7)
            await anext(frames)

            self.broker.publish(7)
            pending = asyncio.ensure_future(anext(frames))
            await asyncio.sleep(self.MIN_INTERVAL / 2)
            # The frame for the previous change is still being held when this
            # one lands, so the frame that follows covers it.
            self.assertFalse(pending.done())
            self.broker.publish(7)
            frame = await pending

            self.assertTrue(frame.startswith(b"event: changed\n"))
            # The change was neither dropped nor sent a second time.
            self.assertEqual(await anext(frames), b": ping\n\n")

            # A change after that frame gets a frame of its own.
            self.broker.publish(7)
            self.assertTrue((await anext(frames)).startswith(b"event: changed\n"))

    async def test_a_steady_trickle_is_spaced_out_and_its_last_change_still_goes_out(self):
        async def trickle():
            # Like the email worker's bulk send: a change every few
            # milliseconds for longer than a single hold.
            for _ in range(20):
                self.broker.publish(7)
                last_published = time.monotonic()
                await asyncio.sleep(0.02)
            return last_published

        async with aclosing(self.spaced()) as frames:
            await self.skip_opening(frames)
            writer = asyncio.ensure_future(trickle())
            sent = []
            while (frame := await anext(frames)) != b": ping\n\n":
                self.assertTrue(frame.startswith(b"event: changed\n"))
                sent.append(time.monotonic())

        self.assertTrue(writer.done())
        # The first change went out at once and the rest were held, so twenty
        # changes arrived as a few frames spaced at least the minimum apart
        # rather than as one frame per change.
        self.assertGreaterEqual(len(sent), 2)
        gaps = [later - earlier for earlier, later in pairwise(sent)]
        self.assertGreaterEqual(min(gaps), self.MIN_INTERVAL - self.SLACK)
        # The trailing change is covered by a frame sent after it.
        self.assertGreater(sent[-1], writer.result())

    async def test_a_hold_never_runs_past_the_deadline(self):
        stream = self.spaced(deadline=time.monotonic() + 0.5, min_interval=30)
        async with aclosing(stream) as frames:
            await self.skip_opening(frames)
            self.broker.publish(7)
            await anext(frames)
            self.broker.publish(7)
            # The thirty-second hold is cut short at the deadline.
            collected = await asyncio.wait_for(self.collect(frames), 3)

        self.assertEqual(len(collected), 2)
        self.assertTrue(collected[0].startswith(b"event: changed\n"))
        self.assertEqual(collected[1], b"event: reconnect\ndata: {}\n\n")
