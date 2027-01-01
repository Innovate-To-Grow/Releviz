import uuid
from datetime import timedelta

from django.core import mail
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.mail.services import dispatch_email_job
from apps.scheduling.models import Event, EventInvitation
from apps.scheduling.tests.temporary_access_session.fixtures import TemporaryParticipantAccessCase


class IdentityTests(TemporaryParticipantAccessCase):
    def test_temporary_and_full_members_receive_the_correct_manual_links_and_resends(self):
        self.event.response_deadline = timezone.now() + timedelta(days=1)
        self.event.save(update_fields=["response_deadline", "updated_at"])
        self.create_managed()
        self.create_managed(name="Full Member", email="full@example.com")
        first = self.send_invitation()
        self.assertEqual(first.status_code, 202, first.data)
        self.assertEqual(first.data["enqueued"], 1)
        self.assertEqual(first.data["delivery"]["pending"], 1)
        self.assertEqual(len(mail.outbox), 0)
        managed_job = EmailDeliveryJob.objects.filter(recipient="managed@example.com").first()
        dispatch_email_job(managed_job.pk)
        self.assertIn("/temp-access?code=TEMP123", mail.outbox[-1].body)
        self.assertIn("Open the link to share your availability.", mail.outbox[-1].body)
        self.assertIn("please do not forward it", mail.outbox[-1].body)
        self.assertNotIn("six-digit", mail.outbox[-1].body)
        self.assertNotIn("six-digit", mail.outbox[-1].attachments[0][1])
        self.assertIn("/temp-access?code=TEMP123", mail.outbox[-1].attachments[0][1])

        full = self.send_invitation("full@example.com")
        self.assertEqual(full.status_code, 202)
        full_job = EmailDeliveryJob.objects.filter(recipient="full@example.com").first()
        dispatch_email_job(full_job.pk)
        self.assertIn("/event?code=TEMP123", mail.outbox[-1].body)
        self.assertNotIn("/temp-access", mail.outbox[-1].body)

        resent = self.send_invitation()
        self.assertEqual(resent.status_code, 202)
        self.assertEqual(resent.data["enqueued"], 1)
        self.assertEqual(
            EmailDeliveryJob.objects.filter(recipient="managed@example.com").count(),
            3,
        )

    def test_cross_event_temp_invitation_requires_create_person_and_is_atomic(self):
        self.create_managed()
        other_event = Event.objects.create(
            code="OTHER456",
            name="Other organizer event",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[2],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )

        response = self.organizer_client.post(
            f"/events/invitations?code={other_event.code}",
            {
                "emails": ["full@example.com", "managed@example.com"],
                "message": "Please add your time.",
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertIn("managed@example.com", response.data["error"])
        self.assertIn("Create person", response.data["error"])
        self.assertFalse(EventInvitation.objects.filter(event=other_event).exists())
        self.assertFalse(EmailDeliveryJob.objects.filter(event=other_event).exists())
        self.assertFalse(EmailDeliveryRequest.objects.filter(event=other_event).exists())
        self.assertEqual(len(mail.outbox), 0)
