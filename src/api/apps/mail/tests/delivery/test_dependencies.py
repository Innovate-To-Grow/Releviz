import uuid
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_email_job, enqueue_email_job
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase


class DependenciesTests(EmailDeliveryJobCase):
    def test_final_cancellation_dependencies_and_exhausted_claims_are_safe(self):
        recipient = "calendar-dependency@example.com"
        event_id = self.event.event_id
        now = timezone.now()
        predecessor, _created = enqueue_email_job(
            idempotency_key=f"final-confirmation:{event_id}:0:{recipient}",
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            recipient=recipient,
            subject="Confirmed",
            body="request",
            message_id="<dependency-confirmation@releviz.local>",
            event=self.event,
        )
        predecessor.status = EmailDeliveryJob.Status.PROCESSING
        predecessor.attempt_count = 1
        predecessor.locked_at = now
        predecessor.lock_token = uuid.uuid4()
        predecessor.save(
            update_fields=[
                "status",
                "attempt_count",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        cancellation, _created = enqueue_email_job(
            idempotency_key=f"final-cancellation:{event_id}:1:{recipient}",
            message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION,
            recipient=recipient,
            subject="Canceled",
            body="cancel",
            message_id="<dependency-cancellation@releviz.local>",
            event=self.event,
        )

        waiting = dispatch_email_job(cancellation.pk, now=now)
        self.assertEqual(waiting["attempted"], False)
        cancellation.refresh_from_db()
        self.assertEqual(cancellation.status, EmailDeliveryJob.Status.PENDING)
        self.assertEqual(cancellation.next_attempt_at, now + timedelta(seconds=5))

        predecessor.status = EmailDeliveryJob.Status.RETRY
        predecessor.save(update_fields=["status", "updated_at"])
        canceled = dispatch_email_job(cancellation.pk, now=now + timedelta(seconds=5))
        self.assertEqual(canceled, {"attempted": False, "status": "canceled"})
        cancellation.refresh_from_db()
        self.assertIn("preceding calendar request", cancellation.last_error)

        for key in (
            "final-cancellation:malformed",
            f"final-cancellation:{event_id}:not-a-sequence:recipient@example.com",
        ):
            malformed, _created = enqueue_email_job(
                idempotency_key=key,
                message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION,
                recipient=f"malformed-{uuid.uuid4()}@example.com",
                subject="Malformed dependency",
                body="cancel",
                message_id=f"<{uuid.uuid4()}@releviz.local>",
                event=self.event,
            )
            self.assertEqual(
                dispatch_email_job(malformed.pk)["status"],
                EmailDeliveryJob.Status.SENT,
            )

        missing, _created = enqueue_email_job(
            idempotency_key=(f"final-cancellation:{event_id}:1:missing-predecessor@example.com"),
            message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION,
            recipient="missing-predecessor@example.com",
            subject="Missing dependency",
            body="cancel",
            message_id="<missing-dependency@releviz.local>",
            event=self.event,
        )
        self.assertEqual(dispatch_email_job(missing.pk)["status"], "canceled")

        with patch("apps.mail.services.log.logger.error") as log_terminal_failure:
            for position, last_error in enumerate(("", "previous failure")):
                exhausted, _created = self.enqueue(
                    recipient=f"exhausted-{position}@example.com",
                    max_attempts=1,
                )
                exhausted.attempt_count = exhausted.max_attempts
                exhausted.last_error = last_error
                exhausted.save(update_fields=["attempt_count", "last_error", "updated_at"])
                result = dispatch_email_job(exhausted.pk)
                self.assertEqual(result["attempted"], False)
                self.assertEqual(result["status"], EmailDeliveryJob.Status.PERMANENT_FAILURE)
                exhausted.refresh_from_db()
                self.assertEqual(
                    exhausted.last_error,
                    last_error or "Maximum delivery attempts reached.",
                )

        self.assertEqual(log_terminal_failure.call_count, 2)
        for call in log_terminal_failure.call_args_list:
            self.assertEqual(call.args[0], "email_delivery_failed")
            self.assertEqual(
                call.kwargs["extra"]["status"],
                EmailDeliveryJob.Status.PERMANENT_FAILURE,
            )
