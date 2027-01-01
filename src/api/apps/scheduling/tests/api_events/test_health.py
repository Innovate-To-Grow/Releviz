from unittest.mock import patch

from django.db import DatabaseError
from django.test import override_settings

from apps.scheduling.tests.api_events.fixtures import RelevizApiCase


class HealthTests(RelevizApiCase):
    # Pinned so a SENTRY_RELEASE exported in the shell cannot change the bodies.
    @override_settings(APP_RELEASE="")
    def test_health_and_missing_or_unknown_event_errors(self):
        live = self.client.get("/health/live")
        self.assertEqual(live.data, {"ok": True, "release": None})
        self.assertIn("no-store", live["Cache-Control"])
        for path in ["/health", "/health/ready"]:
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                response.data, {"ok": True, "checks": {"database": "ok"}, "release": None}
            )
            self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(self.client.get("/api/health").status_code, 404)
        self.authenticate(self.organizer)
        for path in [
            "/events",
            "/events/participants",
            "/events/participants/update",
            "/events/participants/update/unhide",
            "/events/weights",
        ]:
            response = self.client.get(path) if "update" not in path else self.client.put(path)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get("/events?code=NOPE").status_code, 404)
        self.assertEqual(self.client.get("/events/participants?code=NOPE").status_code, 404)
        self.assertEqual(
            self.client.put("/events/participants/update?code=NOPE&participantId=x").status_code,
            404,
        )
        self.assertEqual(
            self.client.put(
                "/events/participants/update/unhide?code=NOPE&participantId=x"
            ).status_code,
            404,
        )
        self.assertEqual(self.client.get("/events/weights?code=NOPE").status_code, 404)

    @override_settings(APP_RELEASE="")
    @patch("apps.scheduling.endpoints.common.health.connection.cursor")
    def test_readiness_reports_database_failure_without_details(self, cursor):
        cursor.side_effect = DatabaseError("database credentials must not leak")

        for path in ["/health", "/health/ready"]:
            with self.assertLogs(
                "apps.scheduling.endpoints.common.health", level="WARNING"
            ) as logs:
                response = self.client.get(path)
            self.assertEqual(response.status_code, 503)
            self.assertEqual(
                response.data,
                {"ok": False, "checks": {"database": "unavailable"}, "release": None},
            )
            self.assertNotContains(response, "credentials", status_code=503)
            self.assertIn("readiness_check_failed", logs.output[0])

    @override_settings(APP_RELEASE="0123456789abcdef0123456789abcdef01234567")
    def test_health_probes_report_the_release(self):
        release = "0123456789abcdef0123456789abcdef01234567"
        self.assertEqual(self.client.get("/health/live").data, {"ok": True, "release": release})
        for path in ["/health", "/health/ready"]:
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                response.data, {"ok": True, "checks": {"database": "ok"}, "release": release}
            )

        with patch("apps.scheduling.endpoints.common.health.connection.cursor") as cursor:
            cursor.side_effect = DatabaseError("unavailable")
            for path in ["/health", "/health/ready"]:
                with self.assertLogs("apps.scheduling.endpoints.common.health", level="WARNING"):
                    response = self.client.get(path)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(
                    response.data,
                    {"ok": False, "checks": {"database": "unavailable"}, "release": release},
                )
