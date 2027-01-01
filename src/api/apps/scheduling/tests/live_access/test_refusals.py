from types import SimpleNamespace
from unittest.mock import patch

from django.test import override_settings

from apps.scheduling.services.live import availability
from apps.scheduling.tests.live_access.fixtures import EventStreamViewCase, postgres


class RefusalsTests(EventStreamViewCase):
    def test_code_is_required(self):
        self.authenticate(self.organizer)
        response = self.client.get("/events/stream")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data, {"error": "code is required"})

    def test_an_unknown_code_is_not_found(self):
        self.authenticate(self.organizer)
        response = self.client.get("/events/stream?code=NOPE")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.data, {"error": "Event not found"})

    def test_refusals_are_json_even_when_the_client_asks_for_an_event_stream(self):
        self.authenticate(self.organizer)
        response = self.client.get("/events/stream?code=NOPE", HTTP_ACCEPT="text/event-stream")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertEqual(response.json(), {"error": "Event not found"})

    def test_a_non_organizer_is_forbidden(self):
        self.assertEqual(self.client.get("/events/stream?code=STREAM").status_code, 401)

        self.authenticate(self.other)
        response = self.client.get("/events/stream?code=STREAM")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(
            response.data,
            {"error": "You do not have permission to view event activity"},
        )

    @override_settings(LIVE_STREAM_ENABLED=False)
    async def test_the_kill_switch_answers_204_with_a_retry_after(self):
        with postgres():
            response = await self.organizer_stream_request()

        self.assertDeclined(response, reason="Live updates are disabled", retry_after="300")

    def test_a_cross_origin_client_can_read_why_and_when_to_retry(self):
        # The workspace calls the API from another origin, so the decline's
        # headers only reach it when CORS exposes them.
        self.authenticate(self.organizer)
        with postgres():
            response = self.client.get(
                "/events/stream?code=STREAM", HTTP_ORIGIN="http://localhost:3000"
            )

        self.assertEqual(response.status_code, 204)
        self.assertEqual(response["Access-Control-Allow-Origin"], "http://localhost:3000")
        exposed = {
            name.strip().lower() for name in response["Access-Control-Expose-Headers"].split(",")
        }
        self.assertLessEqual({"retry-after", "x-live-stream-unavailable"}, exposed)

    def test_a_wsgi_client_is_declined(self):
        self.authenticate(self.organizer)
        with postgres():
            response = self.client.get("/events/stream?code=STREAM")

        self.assertDeclined(response, reason="Live updates need the ASGI server", retry_after="300")

    async def test_a_database_other_than_postgresql_is_declined(self):
        # The suite runs on SQLite or PostgreSQL, so the vendor is pinned
        # rather than read off whichever backend is in use.
        with patch.object(availability, "connection", SimpleNamespace(vendor="sqlite")):
            response = await self.organizer_stream_request()

        self.assertDeclined(response, reason="Live updates need PostgreSQL", retry_after="300")

    async def test_a_decline_is_not_logged_as_an_error(self):
        # Django logs every 5xx on ``django.request`` at ERROR, which reaches
        # Sentry; a 204 decline must not, however often the client retries.
        with (
            override_settings(LIVE_STREAM_ENABLED=False),
            postgres(),
            self.assertNoLogs("django.request", level="WARNING"),
        ):
            response = await self.organizer_stream_request()

        self.assertEqual(response.status_code, 204)
