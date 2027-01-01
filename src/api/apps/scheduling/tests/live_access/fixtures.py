from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import patch

from django.test import AsyncClient, TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.endpoints.events import stream as stream_view
from apps.scheduling.models import Event
from apps.scheduling.services.live import availability
from apps.scheduling.services.live.broker import reset_broker
from apps.scheduling.services.live.listener import PostgresListener
from apps.scheduling.services.live.stream import event_changes


def postgres():
    """Make the availability check see PostgreSQL whatever database the tests run on."""

    return patch.object(availability, "connection", SimpleNamespace(vendor="postgresql"))


class StreamSpy:
    """Stand in for the view's ``event_changes`` and keep every generator it built.

    Django's async test client wraps ``streaming_content`` in a closer of its
    own that never reaches the generator inside, so a test that wants the
    stream to unsubscribe has to close the generator itself.
    """

    def __init__(self):
        self.calls = []
        self.generators = []

    def __call__(self, *args, **kwargs):
        generator = event_changes(*args, **kwargs)
        self.calls.append((args, kwargs))
        self.generators.append(generator)
        return generator

    async def close(self):
        for generator in self.generators:
            await generator.aclose()


class EventStreamViewCase(TestCase):
    def setUp(self):
        reset_broker()
        self.addCleanup(reset_broker)
        self.organizer = create_member("stream-organizer@example.com")
        self.other = create_member("stream-other@example.com")
        self.event = Event.objects.create(
            code="STREAM",
            name="Stream",
            organizer=self.organizer,
            mode="inperson",
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            slot_minutes=30,
            meeting_duration_minutes=30,
            days=[1],
        )
        self.client = APIClient()
        self.async_client = AsyncClient()
        # Django's async client only turns per-request headers into ASGI
        # scope headers, so the headers the browser sends travel with every
        # call: the bearer token and the event-stream Accept header, which
        # default content negotiation would refuse with a 406.
        self.organizer_headers = {
            "Authorization": f"Bearer {token_for(self.organizer)}",
            "Accept": "text/event-stream",
        }

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def assertDeclined(self, response, *, reason, retry_after):
        """A decline is an empty 204 that names the reason and when to try again.

        A 204 is a success, so the load balancer's 5xx alarm and Django's
        error log stay quiet while the client falls back to polling.
        """

        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.content, b"")
        self.assertNotIn("Content-Type", response)
        self.assertEqual(response["Retry-After"], retry_after)
        self.assertEqual(response["X-Live-Stream-Unavailable"], reason)
        self.assertIn("no-store", response["Cache-Control"])

    async def organizer_stream_request(self):
        return await self.async_client.get(
            "/events/stream", {"code": "STREAM"}, headers=self.organizer_headers
        )

    @asynccontextmanager
    async def open_stream(self, spy=None):
        """Open the organizer's stream on the ASGI client and close its generator after."""

        spy = spy or StreamSpy()
        # The shared broker would start the real listener on the first
        # subscription; on SQLite that means psycopg trying to connect.
        with (
            postgres(),
            patch.object(PostgresListener, "start", autospec=True),
            patch.object(stream_view, "event_changes", spy),
        ):
            try:
                yield await self.organizer_stream_request()
            finally:
                await spy.close()
