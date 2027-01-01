import uuid
from datetime import timedelta

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event
from apps.scheduling.services.finalization import (
    FinalizationError,
    cancel_active_final_meeting,
    confirm_final_meeting,
)
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase


class IdempotencyTests(FinalizationDomainCase):
    def test_confirmation_idempotency_conflicts_reopen_and_reconfirmation(self):
        self.participant("available", [1, 1, 1, 1] + [0] * 8)
        key = uuid.uuid4()
        normalized = self.normalized()
        first = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=1,
            idempotency_key=key,
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="inperson",
            location="Room 101",
        )
        duplicate = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=1,
            idempotency_key=key,
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="inperson",
            location="Room 101",
        )
        self.assertTrue(duplicate["idempotent"])
        self.assertEqual(duplicate["jobs"], [])
        repeated_with_new_key = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=1,
            idempotency_key=uuid.uuid4(),
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="inperson",
            location="Room 101",
        )
        self.assertTrue(repeated_with_new_key["idempotent"])
        self.assertEqual(EmailDeliveryJob.objects.count(), 1)

        with self.assertRaisesMessage(FinalizationError, "different final-time details"):
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.organizer,
                expected_version=1,
                idempotency_key=key,
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="Different Room",
            )
        with self.assertRaisesMessage(FinalizationError, "Reopen the event"):
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.organizer,
                expected_version=2,
                idempotency_key=uuid.uuid4(),
                starts_at=normalized["starts_at"] + timedelta(hours=1),
                ends_at=normalized["ends_at"] + timedelta(hours=1),
                channel="inperson",
                location="Room 101",
            )

        EmailDeliveryJob.objects.filter(
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION
        ).update(
            status=EmailDeliveryJob.Status.SENT,
            sent_at=timezone.now(),
        )
        self.event.refresh_from_db()
        jobs = cancel_active_final_meeting(self.event)
        meeting = first["meeting"]
        meeting.refresh_from_db()
        self.assertFalse(meeting.active)
        self.assertEqual(meeting.calendar_sequence, 1)
        self.assertEqual(len(jobs), 1)
        self.assertIn("METHOD:CANCEL", jobs[0].attachments[0]["content"])
        self.assertIn("[canceled]", str(meeting))
        self.assertEqual(cancel_active_final_meeting(self.event), [])

        with self.assertRaisesMessage(FinalizationError, "superseded"):
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.organizer,
                expected_version=2,
                idempotency_key=key,
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="Room 101",
            )

        self.event.status = Event.Status.ACTIVE
        self.event.version = 3
        self.event.save(update_fields=["status", "version", "updated_at"])
        reconfirmed = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=3,
            idempotency_key=uuid.uuid4(),
            starts_at=normalized["starts_at"] + timedelta(hours=1),
            ends_at=normalized["ends_at"] + timedelta(hours=1),
            channel="inperson",
            location="Room 202",
        )
        reconfirmed["meeting"].refresh_from_db()
        self.assertEqual(reconfirmed["meeting"].calendar_sequence, 2)
        self.assertEqual(
            reconfirmed["meeting"].calendar_uid,
            first["meeting"].calendar_uid,
        )
