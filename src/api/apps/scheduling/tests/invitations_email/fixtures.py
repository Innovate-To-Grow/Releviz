"""The email an invitation or reminder preview shows: exactly what is sent, minus the private link."""

import uuid
from datetime import timedelta

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.invitations_roster.delivery import RosterDeliveryCase

FRONTEND = "https://app.releviz.test"


SENDER = "noreply@releviz.test"


def without_token(value: str, invitation: EventInvitation) -> str:
    """``value`` with the invitation's private token swapped for the preview stand-in."""

    return value.replace(str(invitation.access_token), "preview")


class RosterInvitationEmailPreviewCase(RosterDeliveryCase):
    maxDiff = None

    def setUp(self):
        self.create_roster_event(
            "email-preview-owner@example.com",
            "EMAILPV1",
            "Planning day",
            response_deadline=timezone.now() + timedelta(days=7),
        )

    def preview(self, people, **extra):
        response = self.post(
            {"participantIds": [str(person.pk) for person in people], "preview": True, **extra}
        )
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def send(self, people):
        response = self.post(
            {
                "participantIds": [str(person.pk) for person in people],
                "idempotencyKey": str(uuid.uuid4()),
            }
        )
        self.assertEqual(response.status_code, 202, response.data)
        return response.data

    def stored_counts(self):
        return (
            EventInvitation.objects.count(),
            EmailDeliveryJob.objects.count(),
            EmailDeliveryRequest.objects.count(),
        )

    def assert_matches_the_send(self, email, invitation):
        """The preview is the queued invitation, token for token."""

        job = EmailDeliveryJob.objects.get(
            invitation=invitation, message_type=EmailMessageLog.MessageType.INVITATION
        )
        self.assertIn(str(invitation.access_token), job.body)
        self.assertIn(str(invitation.access_token), job.html_body)
        self.assertEqual(email["subject"], job.subject)
        self.assertEqual(email["text"], without_token(job.body, invitation))
        self.assertEqual(email["html"], without_token(job.html_body, invitation))
        self.assertEqual(
            email["attachments"], [attachment["filename"] for attachment in job.attachments]
        )
