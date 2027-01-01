import uuid

from django.core import mail
from django.test import override_settings

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_due_email_jobs, dispatch_email_job
from apps.scheduling.models import Event, EventInvitation
from apps.scheduling.services.invitations import (
    EventEmailRequestError,
    invitation_body,
    upsert_and_send_invitations,
)
from apps.scheduling.services.messages.ics import response_deadline_ics
from apps.scheduling.tests.invitations_service.fixtures import InvitationServiceCase


class InvitationJobsTests(InvitationServiceCase):
    @override_settings(FRONTEND_URL="https://app.example.com")
    def test_invitation_jobs_are_durable_replay_safe_and_content_addressed(self):
        key = uuid.uuid4()
        result = upsert_and_send_invitations(
            event=self.event,
            emails=["participant@example.com", "manual@example.com"],
            invited_by=self.organizer,
            idempotency_key=key,
            message="Please respond",
        )
        self.assertFalse(result["idempotent"])
        self.assertEqual(result["createdJobCount"], 2)
        self.assertEqual(len(result["invitations"]), 2)
        self.assertEqual(len(mail.outbox), 0)
        ics = response_deadline_ics(self.event)
        self.assertIn("BEGIN:VEVENT", ics.content)
        self.assertIn(
            "SUMMARY:Fill availability for Plan\\; Comma\\, Back\\\\slash\\nNew",
            ics.content,
        )
        self.assertIn("TRIGGER:-PT24H", ics.content)
        self.assertIsNone(response_deadline_ics(Event(code="NODATE", name="No date")))
        self.assertEqual(
            EmailDeliveryJob.objects.filter(status=EmailDeliveryJob.Status.PENDING).count(),
            2,
        )
        request_record = result["request"]
        self.assertIn(str(key), str(request_record))
        self.assertEqual(request_record.jobs.count(), 2)

        dispatch = dispatch_due_email_jobs(limit=10)
        self.assertEqual(dispatch["sent"], 2)
        self.assertEqual(
            {message.to[0] for message in mail.outbox},
            {"manual@example.com", "participant@example.com"},
        )
        participant_email = next(
            message for message in mail.outbox if message.to == ["participant@example.com"]
        )
        self.assertIn("https://app.example.com/event?code=ABC123", participant_email.body)
        participant_invitation = EventInvitation.objects.get(email="participant@example.com")
        self.assertIn(
            f"&invitation={participant_invitation.access_token}",
            participant_email.body,
        )
        invitation_html = participant_email.alternatives[0].content
        self.assertIn("/brand/releviz-logo.png", invitation_html)
        self.assertIn("Share your availability", invitation_html)
        self.assertIn(f"&amp;invitation={participant_invitation.access_token}", invitation_html)
        self.assertIn("Please respond", invitation_html)
        self.assertEqual(
            participant_email.attachments[0][0],
            "releviz-ABC123-availability.ics",
        )
        invitations = list(EventInvitation.objects.order_by("email"))
        self.assertTrue(all(invitation.last_sent_at for invitation in invitations))
        self.assertTrue(all(invitation.first_sent_at for invitation in invitations))
        self.assertIn("Message from organizer", invitation_body(invitations[1]))
        self.assertTrue(EventInvitation.objects.filter(member=self.participant).exists())
        self.assertEqual(
            EmailMessageLog.objects.filter(
                message_type=EmailMessageLog.MessageType.INVITATION,
                status=EmailMessageLog.Status.SENT,
            ).count(),
            2,
        )

        replay = upsert_and_send_invitations(
            event=self.event,
            emails=["participant@example.com", "manual@example.com"],
            invited_by=self.organizer,
            idempotency_key=key,
            message="Please respond",
        )
        self.assertTrue(replay["idempotent"])
        self.assertEqual(replay["createdJobCount"], 2)
        for job in replay["jobs"]:
            self.assertFalse(dispatch_email_job(job.pk)["attempted"])
        self.assertEqual(len(mail.outbox), 2)

        resent = upsert_and_send_invitations(
            event=self.event,
            emails=["manual@example.com", "participant@example.com"],
            invited_by=self.organizer,
            idempotency_key=uuid.uuid4(),
            message="Please respond",
        )
        self.assertFalse(resent["idempotent"])
        self.assertEqual(resent["createdJobCount"], 2)
        self.assertEqual(EmailDeliveryJob.objects.count(), 4)

        changed = upsert_and_send_invitations(
            event=self.event,
            emails=["participant@example.com"],
            invited_by=self.organizer,
            idempotency_key=uuid.uuid4(),
            message="Updated details",
        )
        self.assertEqual(changed["createdJobCount"], 1)
        self.assertEqual(EmailDeliveryJob.objects.count(), 5)

        with self.assertRaisesMessage(EventEmailRequestError, "different invitation details"):
            upsert_and_send_invitations(
                event=self.event,
                emails=["different@example.com"],
                invited_by=self.organizer,
                idempotency_key=key,
                message="Changed",
            )
