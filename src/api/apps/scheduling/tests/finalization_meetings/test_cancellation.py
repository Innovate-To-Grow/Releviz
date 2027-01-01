import uuid

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.services.finalization import cancel_active_final_meeting, confirm_final_meeting
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase


class CancellationTests(FinalizationDomainCase):
    def test_cancel_before_pending_confirmation_delivery_sends_no_calendar_cancel(self):
        self.participant("pending", [1, 1, 1, 1] + [0] * 8)
        normalized = self.normalized()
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
        confirmation = confirmed["jobs"][0]
        self.assertEqual(confirmation.status, EmailDeliveryJob.Status.PENDING)

        self.event.refresh_from_db()
        self.assertEqual(cancel_active_final_meeting(self.event), [])
        confirmation.refresh_from_db()
        self.assertEqual(confirmation.status, EmailDeliveryJob.Status.CANCELED)
        self.assertIn("before delivery", confirmation.last_error)
        cancellation_request = EmailDeliveryRequest.objects.get(
            event=self.event,
            operation=EmailDeliveryRequest.Operation.FINAL_CANCELLATION,
        )
        self.assertEqual(cancellation_request.recipient_count, 0)
        self.assertEqual(cancellation_request.jobs.count(), 0)

    def test_cancel_while_confirmation_is_processing_bounds_retry_and_queues_cancel(self):
        self.participant("processing", [1, 1, 1, 1] + [0] * 8)
        normalized = self.normalized()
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
        confirmation = confirmed["jobs"][0]
        confirmation.status = EmailDeliveryJob.Status.PROCESSING
        confirmation.attempt_count = 1
        confirmation.locked_at = timezone.now()
        confirmation.lock_token = uuid.uuid4()
        confirmation.save(
            update_fields=[
                "status",
                "attempt_count",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )

        self.event.refresh_from_db()
        cancellations = cancel_active_final_meeting(self.event)
        self.assertEqual(len(cancellations), 1)
        confirmation.refresh_from_db()
        self.assertEqual(confirmation.max_attempts, 1)
        self.assertEqual(cancellations[0].status, EmailDeliveryJob.Status.PENDING)
        self.assertIn("METHOD:CANCEL", cancellations[0].attachments[0]["content"])
