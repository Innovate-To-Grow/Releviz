import uuid

from apps.scheduling.models import Event
from apps.scheduling.services.finalization import FinalizationError, confirm_final_meeting
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase


class PermissionsTests(FinalizationDomainCase):
    def test_confirmation_permissions_versions_and_statuses(self):
        normalized = self.normalized()
        with self.assertRaisesMessage(FinalizationError, "Event not found"):
            confirm_final_meeting(
                event_code="NOPE",
                organizer=self.organizer,
                expected_version=1,
                idempotency_key=uuid.uuid4(),
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="",
            )
        with self.assertRaisesMessage(FinalizationError, "Only the organizer"):
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.other,
                expected_version=1,
                idempotency_key=uuid.uuid4(),
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="",
            )
        with self.assertRaisesMessage(FinalizationError, "changed in another session"):
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.organizer,
                expected_version=999,
                idempotency_key=uuid.uuid4(),
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="",
            )

        self.event.status = Event.Status.ARCHIVED
        self.event.save(update_fields=["status", "updated_at"])
        with self.assertRaisesMessage(FinalizationError, "while it is archived"):
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.organizer,
                expected_version=1,
                idempotency_key=uuid.uuid4(),
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="",
            )

        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])
        result = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=1,
            idempotency_key=uuid.uuid4(),
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="virtual",
            location="",
        )
        self.assertEqual(result["meeting"].location, "Room 101")
