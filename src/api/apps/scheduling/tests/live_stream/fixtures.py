import time

from django.test import SimpleTestCase

from apps.scheduling.services.live.broker import ChangeBroker
from apps.scheduling.services.live.stream import event_changes


class FakeListener:
    def __init__(self, broker):
        self.broker = broker

    def start(self):
        pass


class StreamTestCase(SimpleTestCase):
    """Builds streams for event 7 on a broker of its own, with fast defaults."""

    def setUp(self):
        self.broker = ChangeBroker(listener_factory=FakeListener)

    def frames(self, **overrides):
        options = {
            "deadline": time.monotonic() + 60,
            "heartbeat": 5,
            "coalesce": 0,
            "min_interval": 0,
            "broker": self.broker,
        }
        options.update(overrides)
        return event_changes(7, **options)

    async def skip_opening(self, frames):
        """Consume the ``retry`` and ``ready`` frames every stream starts with."""

        await anext(frames)
        await anext(frames)

    async def collect(self, frames):
        return [frame async for frame in frames]
