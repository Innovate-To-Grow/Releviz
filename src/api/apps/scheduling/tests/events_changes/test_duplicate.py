import uuid
from datetime import timedelta

from django.utils import timezone

from apps.scheduling.models import Event, EventDuplicationRequest, UserEvent
from apps.scheduling.tests.events_management.fixtures import EventManagementApiCase


class DuplicateTests(EventManagementApiCase):
    def test_duplicate_is_idempotent_and_copies_only_configuration(self):
        self.authenticate()
        deadline = timezone.now() + timedelta(days=2)
        source = self.event(
            code="COPYFROM",
            name="Planning session",
            mode="mixed",
            location="Room 7",
            participant_view_permission="all_after_submit",
            day_selection_type="specific_dates",
            specific_dates=["2026-09-01"],
            days=[],
            response_deadline=deadline,
            reminders_enabled=False,
            reminder_hours_before=8,
            blocked_slots={"date:2026-09-01": [0]},
        )
        self.participant(source)
        self.invitation(source)
        self.delivery_job(source)
        key = uuid.uuid4()
        payload = {
            "expectedVersion": source.version,
            "idempotencyKey": str(key),
        }

        self.assertEqual(
            self.client.post("/events/duplicate", {}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/events/duplicate?code=UNKNOWN",
                payload,
                format="json",
            ).status_code,
            404,
        )
        self.authenticate(self.other)
        self.assertEqual(self.duplicate(source, payload).status_code, 403)
        self.authenticate()
        self.assertEqual(
            self.duplicate(source, {"idempotencyKey": str(key)}).status_code,
            428,
        )
        self.assertEqual(
            self.duplicate(
                source,
                {"expectedVersion": source.version, "idempotencyKey": "bad"},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.duplicate(
                source,
                {
                    "expectedVersion": source.version,
                    "idempotencyKey": str(uuid.uuid4()),
                    "name": "",
                },
            ).status_code,
            400,
        )
        self.assertEqual(
            self.duplicate(
                source,
                {
                    "expectedVersion": source.version,
                    "idempotencyKey": str(uuid.uuid4()),
                    "name": "x" * 201,
                },
            ).status_code,
            400,
        )

        created = self.duplicate(source, payload)
        self.assertEqual(created.status_code, 201)
        self.assertFalse(created.data["idempotent"])
        duplicate = Event.objects.get(code=created.data["event"]["code"])
        self.assertEqual(duplicate.status, Event.Status.ACTIVE)
        self.assertEqual(duplicate.name, "Planning session (copy)")
        self.assertEqual(duplicate.mode, source.mode)
        self.assertEqual(duplicate.location, source.location)
        self.assertEqual(duplicate.specific_dates, source.specific_dates)
        self.assertEqual(duplicate.blocked_slots, {"date:2026-09-01": [0]})
        self.assertEqual(created.data["event"]["blockedSlots"], {"date:2026-09-01": [0]})
        self.assertEqual(duplicate.response_deadline, deadline)
        self.assertIsNotNone(duplicate.opened_at)
        self.assertFalse(duplicate.participants.exists())
        self.assertFalse(duplicate.invitations.exists())
        self.assertFalse(duplicate.email_delivery_jobs.exists())
        self.assertTrue(
            UserEvent.objects.filter(
                event=duplicate,
                member=self.organizer,
                role="organizer",
            ).exists()
        )

        replay = self.duplicate(source, payload)
        self.assertEqual(replay.status_code, 200)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(replay.data["event"]["code"], duplicate.code)
        request_record = EventDuplicationRequest.objects.get(
            source_event=source,
            idempotency_key=key,
        )
        self.assertIn(source.code, str(request_record))

        conflict = self.duplicate(source, {**payload, "name": "Different copy"})
        self.assertEqual(conflict.status_code, 409)

        stale = self.duplicate(
            source,
            {
                "expectedVersion": source.version + 1,
                "idempotencyKey": str(uuid.uuid4()),
            },
        )
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["event"]["code"], source.code)

        custom = self.duplicate(
            source,
            {
                "expectedVersion": source.version,
                "idempotencyKey": str(uuid.uuid4()),
                "name": "September planning",
            },
        )
        self.assertEqual(custom.status_code, 201)
        self.assertEqual(custom.data["event"]["name"], "September planning")

        duplicate.delete()
        deleted_replay = self.duplicate(source, payload)
        self.assertEqual(deleted_replay.status_code, 410)

        long_source = self.event(code="LONGCOPY", name="x" * 200)
        long_copy = self.duplicate(
            long_source,
            {
                "expectedVersion": long_source.version,
                "idempotencyKey": str(uuid.uuid4()),
            },
        )
        self.assertEqual(long_copy.status_code, 201)
        self.assertEqual(len(long_copy.data["event"]["name"]), 200)
        self.assertTrue(long_copy.data["event"]["name"].endswith(" (copy)"))
