import uuid
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.test import override_settings
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_email_job
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase
from apps.scheduling.models import EventInvitation


class DispatchTests(EmailDeliveryJobCase):
    def test_successful_dispatch_is_logged_and_not_repeated(self):
        job, _ = self.enqueue()
        result = dispatch_email_job(job.pk)
        self.assertEqual(result, {"attempted": True, "status": EmailDeliveryJob.Status.SENT})
        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.SENT)
        self.assertEqual(job.attempt_count, 1)
        self.assertIsNotNone(job.sent_at)
        self.assertIsNone(job.lock_token)
        self.assertEqual(mail.outbox[0].extra_headers["Message-ID"], job.message_id)
        self.assertEqual(mail.outbox[0].attachments[0][0], "meeting.ics")
        self.assertEqual(len(mail.outbox[0].alternatives), 1)
        self.assertEqual(EmailMessageLog.objects.get().delivery_job, job)

        self.assertEqual(
            dispatch_email_job(job.pk),
            {"attempted": False, "status": EmailDeliveryJob.Status.SENT},
        )
        self.assertEqual(
            dispatch_email_job(uuid.uuid4()),
            {"attempted": False, "status": "missing"},
        )

        invitation = EventInvitation.objects.create(
            event=self.event,
            email="linked@example.com",
            invited_by=self.event.organizer,
        )
        linked_final_job, _ = self.enqueue(
            recipient="linked@example.com",
            invitation=invitation,
        )
        dispatch_email_job(linked_final_job.pk)
        invitation.refresh_from_db()
        self.assertIsNone(invitation.last_sent_at)
        self.assertIsNone(invitation.reminder_sent_at)

    @override_settings(PRINT_EMAILS_TO_TERMINAL=True)
    def test_terminal_dispatch_skips_provider_boundary_and_print_failure_retries(self):
        sent_job, _created = self.enqueue(recipient="terminal-success@example.com")
        with patch("apps.mail.messages.terminal_output.print") as print_mock:
            result = dispatch_email_job(sent_job.pk)

        self.assertEqual(result, {"attempted": True, "status": EmailDeliveryJob.Status.SENT})
        print_mock.assert_called_once()
        sent_job.refresh_from_db()
        self.assertIsNone(sent_job.provider_call_started_at)
        self.assertEqual(
            EmailMessageLog.objects.get(delivery_job=sent_job).provider_message_id,
            "terminal",
        )

        failed_job, _created = self.enqueue(
            recipient="terminal-failure@example.com",
            max_attempts=2,
        )
        with patch(
            "apps.mail.messages.terminal_output.print",
            side_effect=OSError("terminal unavailable"),
        ):
            failed = dispatch_email_job(failed_job.pk)

        self.assertEqual(failed["status"], EmailDeliveryJob.Status.RETRY)
        failed_job.refresh_from_db()
        self.assertIsNone(failed_job.provider_call_started_at)
        self.assertEqual(failed_job.last_error, "terminal unavailable")

    def test_not_due_and_fresh_processing_jobs_are_not_claimed(self):
        job, _ = self.enqueue()
        future = timezone.now() + timedelta(hours=1)
        job.next_attempt_at = future
        job.save(update_fields=["next_attempt_at", "updated_at"])
        self.assertEqual(
            dispatch_email_job(job.pk, now=timezone.now()),
            {"attempted": False, "status": EmailDeliveryJob.Status.PENDING},
        )

        job.status = EmailDeliveryJob.Status.PROCESSING
        job.locked_at = timezone.now()
        job.lock_token = uuid.uuid4()
        job.save(update_fields=["status", "locked_at", "lock_token", "updated_at"])
        self.assertEqual(
            dispatch_email_job(job.pk, now=timezone.now()),
            {"attempted": False, "status": EmailDeliveryJob.Status.PROCESSING},
        )
