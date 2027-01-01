import uuid
from unittest.mock import patch

from django.db import IntegrityError

from apps.scheduling.models import Event, EventDeletionRecord
from apps.scheduling.tests.events_management.fixtures import EventManagementApiCase


class CreationTests(EventManagementApiCase):
    def test_creation_avoids_deleted_codes_and_retries_insert_races(self):
        self.authenticate()
        record = EventDeletionRecord.objects.create(
            event_id=uuid.uuid4(),
            code="TOMBSTON",
            organizer=self.organizer,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="f" * 64,
            deleted_version=3,
        )
        self.assertIn("TOMBSTON", str(record))

        with patch(
            "apps.scheduling.services.events.mutations.generate_event_code",
            side_effect=["TOMBSTON", "FRESH001"],
        ):
            created = self.client.post("/events", {"name": "Fresh"}, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["event"]["code"], "FRESH001")

        original_create = Event.objects.create
        attempts = []

        def racing_create(*args, **kwargs):
            if not attempts:
                attempts.append("collision")
                raise IntegrityError("simulated event-code race")
            return original_create(*args, **kwargs)

        with (
            patch(
                "apps.scheduling.services.events.mutations._unique_event_code",
                side_effect=["RACE0001", "RACE0002"],
            ),
            patch.object(Event.objects, "create", side_effect=racing_create),
        ):
            raced = self.client.post("/events", {"name": "Race safe"}, format="json")
        self.assertEqual(raced.status_code, 201)
        self.assertEqual(raced.data["event"]["code"], "RACE0002")

        cleared_deadline = self.client.post(
            "/events",
            {"name": "No deadline", "responseDeadline": None},
            format="json",
        )
        self.assertEqual(cleared_deadline.status_code, 201)
        self.assertIsNone(cleared_deadline.data["event"]["responseDeadline"])

        with (
            patch(
                "apps.scheduling.services.events.mutations._unique_event_code",
                side_effect=["FAIL0001", "FAIL0002", "FAIL0003"],
            ),
            patch.object(
                Event.objects,
                "create",
                side_effect=IntegrityError("persistent simulated race"),
            ),
        ):
            exhausted = self.client.post(
                "/events",
                {"name": "Cannot insert"},
                format="json",
            )
        self.assertEqual(exhausted.status_code, 500)

        invalid = self.client.post(
            "/events",
            {"name": "Invalid reminder", "reminderHoursBefore": True},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        self.assertIn("must be an integer", invalid.data["error"])
