import uuid

from apps.scheduling.models import Event
from apps.scheduling.tests.events_management.fixtures import EventManagementApiCase


class ConflictsTests(EventManagementApiCase):
    def test_duplicate_copies_the_starting_schedule_setting(self):
        self.authenticate()
        source = self.event(code="BUSYCOPY", starting_availability="busy")
        created = self.duplicate(
            source,
            {"expectedVersion": source.version, "idempotencyKey": str(uuid.uuid4())},
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["event"]["startingAvailability"], "busy")
        duplicate = Event.objects.get(code=created.data["event"]["code"])
        self.assertEqual(duplicate.starting_availability, "busy")

    def test_edit_handles_configuration_modes_and_locked_lifecycle_states(self):
        self.authenticate()
        event = self.event(code="NOPEOPLE")
        changed = self.edit(
            event,
            {
                "expectedVersion": event.version,
                "daySelectionType": "specific_dates",
            },
        )
        self.assertEqual(changed.status_code, 400)
        self.assertIn("specificDates", changed.data["error"])

        dates = self.edit(
            event,
            {
                "expectedVersion": event.version,
                "daySelectionType": "specific_dates",
                "specificDates": ["2026-08-12", "2026-08-11"],
                "startTime": "23:00",
                "endTime": "01:00",
                "slotMinutes": 15,
                "timezone": "Europe/Paris",
            },
        )
        self.assertEqual(dates.status_code, 200)
        self.assertEqual(dates.data["event"]["specificDates"], ["2026-08-11", "2026-08-12"])

        renamed = self.edit(
            event,
            {
                "expectedVersion": dates.data["event"]["version"],
                "name": "Specific-date event",
            },
        )
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.data["event"]["specificDates"], ["2026-08-11", "2026-08-12"])

        weekdays = self.edit(
            event,
            {
                "expectedVersion": renamed.data["event"]["version"],
                "daySelectionType": "days_of_week",
                "mode": "virtual",
            },
        )
        self.assertEqual(weekdays.status_code, 200)
        self.assertEqual(weekdays.data["event"]["days"], [1, 2, 3, 4, 5])
        self.assertEqual(weekdays.data["event"]["location"], "")

        archived = self.event(code="ARCHEDIT", status=Event.Status.ARCHIVED, opened_at=None)
        self.assertEqual(
            self.edit(
                archived,
                {"expectedVersion": archived.version, "name": "Cannot edit"},
            ).status_code,
            400,
        )

        finalized = self.event(code="FINALEDT", status=Event.Status.FINALIZED)
        self.assertEqual(
            self.edit(
                finalized,
                {"expectedVersion": finalized.version, "name": "Cannot edit"},
            ).status_code,
            400,
        )

        closed = self.event(code="MEETING", status=Event.Status.CLOSED)
        self.final_meeting(closed)
        locked = self.edit(
            closed,
            {"expectedVersion": closed.version, "name": "Calendar would be stale"},
        )
        self.assertEqual(locked.status_code, 400)
        self.assertIn("Reopen", locked.data["error"])
