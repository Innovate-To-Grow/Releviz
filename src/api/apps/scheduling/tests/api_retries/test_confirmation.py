import uuid
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.models import EventInvitation, FinalMeeting
from apps.scheduling.tests.api_retries.fixtures import FRONTEND, DeliveryRetryPreviewCase


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL="noreply@releviz.test")
class ConfirmationTests(DeliveryRetryPreviewCase):
    def test_final_confirmation_retry_preview_needs_no_redaction(self):
        now = timezone.now()
        meeting = FinalMeeting.objects.create(
            event=self.event,
            starts_at=now,
            ends_at=now + timedelta(minutes=30),
            timezone="UTC",
            channel="virtual",
            location="Online",
            calendar_uid=f"retry-preview-{self.event.event_id}@releviz",
            calendar_sequence=0,
            confirmed_by=self.organizer,
            confirmed_at=now,
        )
        ada = self.people["Ada"]
        EventInvitation.objects.filter(member=ada.member).update(first_sent_at=now)
        job = EmailDeliveryJob.objects.create(
            idempotency_key=f"final-confirmation:{self.event.event_id}:{meeting.calendar_sequence}:a",
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            recipient="ada@example.com",
            subject="Confirmed: Retry day",
            body="Confirmed text",
            html_body="<p>Confirmed</p>",
            attachments=[{"filename": "final.ics", "content": "x", "mimetype": "text/calendar"}],
            message_id="<final-retry@releviz.local>",
            event=self.event,
            status=EmailDeliveryJob.Status.PERMANENT_FAILURE,
        )
        delivery_request = EmailDeliveryRequest.objects.create(
            event=self.event,
            requested_by=self.organizer,
            operation=EmailDeliveryRequest.Operation.FINAL_CONFIRMATION,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="f" * 64,
            recipient_count=1,
            created_job_count=1,
        )
        delivery_request.jobs.add(job)

        preview = self.preview(delivery_request)

        self.assertEqual(preview.status_code, 200, preview.data)
        self.assertEqual(preview.data["retryable"], 1)
        self.assertEqual(preview.data["sample"], {"name": "Ada Person", "email": "ada@example.com"})
        self.assertEqual(
            preview.data["email"],
            {
                "from": "noreply@releviz.test",
                "replyTo": "",
                "to": "Ada Person <ada@example.com>",
                "subject": "Confirmed: Retry day",
                "html": "<p>Confirmed</p>",
                "text": "Confirmed text",
                "attachments": ["final.ics"],
            },
        )
