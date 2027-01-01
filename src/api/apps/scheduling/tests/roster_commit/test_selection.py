import uuid
from datetime import timedelta
from unittest.mock import patch

from django.db import IntegrityError
from django.utils import timezone

from apps.scheduling.models import Event, FinalMeeting
from apps.scheduling.services import roster_imports
from apps.scheduling.services.invitations import EventEmailRequestError
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class SelectionTests(RosterImportDatabaseEdgeCase):
    def test_commit_rejects_invalid_state_actor_rows_and_integrity_race(self):
        batch = self.preview()
        for payload, message in [
            ({"mode": "unknown", "idempotencyKey": str(uuid.uuid4())}, "mode"),
            ({"mode": "merge", "idempotencyKey": "bad"}, "UUID"),
        ]:
            with (
                self.subTest(payload=payload),
                self.assertRaisesMessage(roster_imports.RosterImportError, message),
            ):
                roster_imports.commit_roster_import(
                    event=self.event,
                    batch_id=batch.pk,
                    organizer=self.organizer,
                    data=payload,
                )

        with self.assertRaisesMessage(roster_imports.RosterImportError, "not found"):
            roster_imports.commit_roster_import(
                event=self.event,
                batch_id=uuid.uuid4(),
                organizer=self.organizer,
                data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            )
        with self.assertRaisesMessage(roster_imports.RosterImportError, "Only the organizer"):
            roster_imports.commit_roster_import(
                event=self.event,
                batch_id=batch.pk,
                organizer=self.outsider,
                data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            )

        self.event.status = Event.Status.FINALIZED
        self.event.save(update_fields=["status", "updated_at"])
        with self.assertRaisesMessage(
            roster_imports.RosterImportError,
            "Responses cannot change while the event is finalized",
        ):
            roster_imports.commit_roster_import(
                event=self.event,
                batch_id=batch.pk,
                organizer=self.organizer,
                data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            )
        self.event.status = Event.Status.ACTIVE
        self.event.save(update_fields=["status", "updated_at"])

        final_meeting = FinalMeeting.objects.create(
            event=self.event,
            starts_at=timezone.now() + timedelta(days=1),
            ends_at=timezone.now() + timedelta(days=1, minutes=30),
            timezone="UTC",
            channel="inperson",
            location="Room",
            calendar_uid=f"final-{self.event.event_id}@releviz",
            confirmed_by=self.organizer,
            confirmed_at=timezone.now(),
        )
        with self.assertRaisesMessage(roster_imports.RosterImportError, "confirmed meeting"):
            roster_imports.commit_roster_import(
                event=self.event,
                batch_id=batch.pk,
                organizer=self.organizer,
                data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            )
        final_meeting.delete()

        row = batch.rows.get(row_number=2)
        row.selected = False
        row.save(update_fields=["selected", "updated_at"])
        with self.assertRaisesMessage(roster_imports.RosterImportError, "Select at least one"):
            roster_imports.commit_roster_import(
                event=self.event,
                batch_id=batch.pk,
                organizer=self.organizer,
                data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            )
        row.selected = True
        row.validation_errors = ["invalid"]
        row.save(update_fields=["selected", "validation_errors", "updated_at"])
        with self.assertRaisesMessage(roster_imports.RosterImportError, "Resolve or deselect"):
            roster_imports.commit_roster_import(
                event=self.event,
                batch_id=batch.pk,
                organizer=self.organizer,
                data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            )
        row.validation_errors = []
        row.save(update_fields=["validation_errors", "updated_at"])

        with patch(
            "apps.scheduling.services.roster_imports.commit.upsert_and_send_invitations",
            side_effect=EventEmailRequestError(
                "Invitation delivery is unavailable.",
                status_code=503,
            ),
        ):
            with self.assertRaisesMessage(
                roster_imports.RosterImportError,
                "Invitation delivery is unavailable.",
            ) as delivery_error:
                roster_imports.commit_roster_import(
                    event=self.event,
                    batch_id=batch.pk,
                    organizer=self.organizer,
                    data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
                )
        self.assertEqual(delivery_error.exception.status_code, 503)

        with patch(
            "apps.scheduling.services.roster_imports.commit._write_roster",
            side_effect=IntegrityError,
        ):
            with self.assertRaisesMessage(roster_imports.RosterImportError, "changed concurrently"):
                roster_imports.commit_roster_import(
                    event=self.event,
                    batch_id=batch.pk,
                    organizer=self.organizer,
                    data={"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
                )
