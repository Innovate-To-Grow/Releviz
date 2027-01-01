from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_email_job
from apps.scheduling.models import FinalMeeting
from apps.scheduling.tests.finalization_api.fixtures import FinalizationApiCase


class ReopenTests(FinalizationApiCase):
    def test_finalization_survives_provider_failure_and_locks_configuration(self):
        self.authenticate(self.organizer)
        confirmed = self.confirm()
        self.assertEqual(confirmed.status_code, 202)
        self.assertEqual(confirmed.data["delivery"]["pending"], 1)
        job = EmailDeliveryJob.objects.get()
        with patch(
            "apps.mail.messages.transport.EmailMultiAlternatives.send",
            side_effect=TimeoutError("provider timeout"),
        ):
            dispatch_email_job(job.pk)
        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.UNCERTAIN)
        self.assertIn("provider timeout", job.last_error)

        participant_url = (
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}"
        )
        self.assertEqual(
            self.client.delete(participant_url, format="json").status_code,
            409,
        )
        self.assertEqual(
            self.client.put(
                f"/events/participants/update/unhide?code={self.event.code}"
                f"&participantId={self.participant.pk}",
                {},
                format="json",
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.put(
                f"/events/weights?code={self.event.code}",
                {"weights": []},
                format="json",
            ).status_code,
            405,
        )
        self.assertEqual(
            self.client.post(
                f"/events/invitations?code={self.event.code}",
                {"emails": ["new@example.com"]},
                format="json",
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.post(
                f"/events/reminders?code={self.event.code}",
                {},
                format="json",
            ).status_code,
            409,
        )

    def test_reopen_cancels_calendar_and_reconfirmation_keeps_uid(self):
        self.authenticate(self.organizer)
        confirmed = self.confirm()
        uid = confirmed.data["finalMeeting"]["calendarUid"]
        finalized_version = confirmed.data["event"]["version"]
        EmailDeliveryJob.objects.filter(
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION
        ).update(
            status=EmailDeliveryJob.Status.SENT,
            sent_at=timezone.now(),
        )
        with self.captureOnCommitCallbacks(execute=True):
            reopened = self.client.put(
                f"/events/lifecycle?code={self.event.code}",
                {
                    "status": "active",
                    "expectedVersion": finalized_version,
                    "responseDeadline": (timezone.now() + timedelta(days=1)).isoformat(),
                },
                format="json",
            )
        self.assertEqual(reopened.status_code, 202)
        self.assertEqual(reopened.data["event"]["status"], "active")
        self.assertIsNone(reopened.data["event"]["finalMeeting"])
        meeting = FinalMeeting.objects.get(event=self.event)
        self.assertFalse(meeting.active)
        self.assertEqual(meeting.calendar_sequence, 1)
        cancellation = EmailDeliveryJob.objects.get(
            message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION
        )
        self.assertEqual(cancellation.status, EmailDeliveryJob.Status.PENDING)
        self.assertIn("METHOD:CANCEL", cancellation.attachments[0]["content"])
        dispatch_email_job(cancellation.pk)
        cancellation_html = mail.outbox[-1].alternatives[0].content
        self.assertIn("Scheduling reopened", cancellation_html)
        self.assertIn("View updated event", cancellation_html)

        self.event.refresh_from_db()
        reconfirmed = self.confirm(
            expectedVersion=self.event.version,
            startsAt="2026-07-20T10:00:00+00:00",
            endsAt="2026-07-20T12:00:00+00:00",
        )
        self.assertEqual(reconfirmed.status_code, 202)
        self.assertEqual(reconfirmed.data["finalMeeting"]["calendarUid"], uid)
        self.assertEqual(reconfirmed.data["finalMeeting"]["calendarSequence"], 2)
