from datetime import timedelta

from django.utils import timezone

from apps.scheduling.models import Event
from apps.scheduling.tests.events_lifecycle.fixtures import LifecycleApiCase


class PermissionsTests(LifecycleApiCase):
    def test_event_creation_status_and_deadline_validation(self):
        self.authenticate(self.organizer)
        active = self.client.post(
            "/events",
            {"name": "Active", "status": "active"},
            format="json",
        )
        self.assertEqual(active.status_code, 201)
        self.assertEqual(active.data["event"]["status"], "active")
        self.assertIsNotNone(active.data["event"]["openedAt"])

        for legacy_status in ("draft", "open"):
            with self.subTest(status=legacy_status):
                legacy = self.client.post(
                    "/events",
                    {"name": "Legacy", "status": legacy_status},
                    format="json",
                )
                self.assertEqual(legacy.status_code, 400)
                self.assertIn("start as active", legacy.data["error"])
        naive_future = (timezone.now() + timedelta(days=1)).replace(tzinfo=None)
        naive_deadline = self.client.post(
            "/events",
            {"name": "Naive deadline", "responseDeadline": naive_future.isoformat()},
            format="json",
        )
        self.assertEqual(naive_deadline.status_code, 201)

        invalid = self.client.post(
            "/events",
            {"name": "Invalid", "status": "closed"},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        past = self.client.post(
            "/events",
            {
                "name": "Past",
                "status": "active",
                "responseDeadline": (timezone.now() - timedelta(minutes=1)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(past.status_code, 400)

    def test_lifecycle_permissions_conflicts_idempotency_and_reopening(self):
        self.authenticate(self.other)
        self.assertEqual(self.client.put("/events/lifecycle", {}, format="json").status_code, 400)
        self.assertEqual(
            self.client.put(
                "/events/lifecycle?code=NOPE",
                {"status": "closed", "expectedVersion": 1},
                format="json",
            ).status_code,
            404,
        )
        self.assertEqual(
            self.transition(Event.Status.CLOSED, self.event.version).status_code,
            403,
        )

        self.authenticate(self.organizer)
        missing_version = self.client.put(
            f"/events/lifecycle?code={self.event.code}",
            {"status": "closed"},
            format="json",
        )
        self.assertEqual(missing_version.status_code, 428)
        bool_version = self.transition(Event.Status.CLOSED, True)
        self.assertEqual(bool_version.status_code, 428)
        invalid_deadline = self.transition(
            Event.Status.ACTIVE,
            self.event.version,
            deadline_marker=True,
            deadline="not-a-date",
        )
        self.assertEqual(invalid_deadline.status_code, 400)
        list_deadline = self.transition(
            Event.Status.ACTIVE,
            self.event.version,
            deadline_marker=True,
            deadline=[],
        )
        self.assertEqual(list_deadline.status_code, 400)

        closed = self.transition(Event.Status.CLOSED, self.event.version)
        self.assertEqual(closed.status_code, 200)
        self.assertEqual(closed.data["event"]["status"], "closed")
        closed_version = closed.data["event"]["version"]

        current_duplicate = self.transition(Event.Status.CLOSED, closed_version)
        self.assertEqual(current_duplicate.status_code, 200)
        self.assertEqual(current_duplicate.data["event"]["version"], closed_version)

        duplicate = self.transition(Event.Status.CLOSED, self.event.version)
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.data["event"]["version"], closed_version)

        stale = self.transition(Event.Status.ARCHIVED, self.event.version)
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["event"]["version"], closed_version)

        self.event.refresh_from_db()
        past = timezone.now() - timedelta(minutes=1)
        self.event.response_deadline = past
        self.event.save(update_fields=["response_deadline"])
        failed_reopen = self.transition(
            Event.Status.ACTIVE,
            self.event.version,
            deadline_marker=True,
            deadline=past.isoformat(),
        )
        self.assertEqual(failed_reopen.status_code, 400)

        future = timezone.now() + timedelta(days=1)
        reopened = self.transition(
            Event.Status.ACTIVE,
            self.event.version,
            deadline_marker=True,
            deadline=future.isoformat(),
        )
        self.assertEqual(reopened.status_code, 200)
        self.assertEqual(reopened.data["event"]["status"], "active")
        self.assertEqual(reopened.data["event"]["version"], self.event.version + 1)

        removed_deadline = self.transition(
            Event.Status.ACTIVE,
            reopened.data["event"]["version"],
            deadline_marker=True,
            deadline=None,
        )
        self.assertEqual(removed_deadline.status_code, 200)

        naive_extension = (future + timedelta(days=1)).replace(tzinfo=None)
        extended = self.transition(
            Event.Status.ACTIVE,
            removed_deadline.data["event"]["version"],
            deadline_marker=True,
            deadline=naive_extension.isoformat(),
        )
        self.assertEqual(extended.status_code, 200)
        self.assertGreater(
            extended.data["event"]["version"],
            reopened.data["event"]["version"],
        )

        invalid_status = self.transition("unknown", extended.data["event"]["version"])
        self.assertEqual(invalid_status.status_code, 400)
        finalization = self.transition(
            Event.Status.FINALIZED,
            extended.data["event"]["version"],
        )
        self.assertEqual(finalization.status_code, 400)
