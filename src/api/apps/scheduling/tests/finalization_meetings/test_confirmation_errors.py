import uuid

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event, EventInvitation, FinalMeeting
from apps.scheduling.services.finalization import FinalizationError, confirm_final_meeting
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase


class ConfirmationErrorsTests(FinalizationDomainCase):
    def test_confirmation_rejects_processing_response_mail_then_cancels_queued_mail(self):
        participant = self.participant("mail-barrier", [1, 1, 1, 1] + [0] * 8)
        invitation = EventInvitation.objects.get(
            event=self.event,
            member=participant.member,
        )
        pending = EmailDeliveryJob.objects.create(
            idempotency_key="finalize-pending-invitation",
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient=invitation.email,
            subject="Pending invitation",
            body="Pending invitation",
            message_id="<finalize-pending-invitation@releviz.local>",
            event=self.event,
            invitation=invitation,
        )
        retry = EmailDeliveryJob.objects.create(
            idempotency_key="finalize-retry-reminder",
            message_type=EmailMessageLog.MessageType.REMINDER,
            recipient=invitation.email,
            subject="Retry reminder",
            body="Retry reminder",
            message_id="<finalize-retry-reminder@releviz.local>",
            event=self.event,
            invitation=invitation,
            status=EmailDeliveryJob.Status.RETRY,
            locked_at=timezone.now(),
            lock_token=uuid.uuid4(),
        )
        processing_token = uuid.uuid4()
        processing = EmailDeliveryJob.objects.create(
            idempotency_key="finalize-processing-reminder",
            message_type=EmailMessageLog.MessageType.REMINDER,
            recipient=invitation.email,
            subject="Processing reminder",
            body="Processing reminder",
            message_id="<finalize-processing-reminder@releviz.local>",
            event=self.event,
            invitation=invitation,
            status=EmailDeliveryJob.Status.PROCESSING,
            attempt_count=1,
            locked_at=timezone.now(),
            lock_token=processing_token,
        )
        normalized = self.normalized()

        with self.assertRaisesMessage(FinalizationError, "in-progress invitations") as caught:
            confirm_final_meeting(
                event_code=self.event.code,
                organizer=self.organizer,
                expected_version=self.event.version,
                idempotency_key=uuid.uuid4(),
                starts_at=normalized["starts_at"],
                ends_at=normalized["ends_at"],
                channel="inperson",
                location="Room 101",
            )
        self.assertEqual(caught.exception.status_code, 409)
        self.event.refresh_from_db()
        pending.refresh_from_db()
        retry.refresh_from_db()
        processing.refresh_from_db()
        self.assertEqual(self.event.status, Event.Status.ACTIVE)
        self.assertFalse(FinalMeeting.objects.filter(event=self.event).exists())
        self.assertEqual(pending.status, EmailDeliveryJob.Status.PENDING)
        self.assertEqual(retry.status, EmailDeliveryJob.Status.RETRY)
        self.assertEqual(processing.status, EmailDeliveryJob.Status.PROCESSING)
        self.assertEqual(processing.lock_token, processing_token)

        processing.status = EmailDeliveryJob.Status.SENT
        processing.sent_at = timezone.now()
        processing.locked_at = None
        processing.lock_token = None
        processing.save(
            update_fields=[
                "status",
                "sent_at",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        confirmed = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=self.event.version,
            idempotency_key=uuid.uuid4(),
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="inperson",
            location="Room 101",
        )
        self.assertFalse(confirmed["idempotent"])
        pending.refresh_from_db()
        retry.refresh_from_db()
        processing.refresh_from_db()
        self.assertEqual(pending.status, EmailDeliveryJob.Status.CANCELED)
        self.assertEqual(retry.status, EmailDeliveryJob.Status.CANCELED)
        self.assertIsNone(retry.locked_at)
        self.assertIsNone(retry.lock_token)
        self.assertIn("finalized before", retry.last_error)
        self.assertEqual(processing.status, EmailDeliveryJob.Status.SENT)
