"""Per-row invitation delivery state, its filters, and the whole-roster ``overall`` block."""

import uuid

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import enqueue_email_job
from apps.scheduling.tests.invitations_roster.delivery import RosterDeliveryCase

ORGANIZER_EMAIL = "overview-owner@example.com"


class RosterDeliveryOverviewCase(RosterDeliveryCase):
    def setUp(self):
        self.create_roster_event(ORGANIZER_EMAIL, "OVERVW01", "Overview")

    def add_job(self, invitation, status, *, message_type=EmailMessageLog.MessageType.INVITATION):
        key = str(uuid.uuid4())
        job, _created = enqueue_email_job(
            idempotency_key=f"overview:{key}",
            message_type=message_type,
            recipient=invitation.email,
            subject="Subject",
            body="Body",
            message_id=f"<overview-{key}@releviz.local>",
            event=self.event,
            invitation=invitation,
        )
        EmailDeliveryJob.objects.filter(pk=job.pk).update(status=status)
        return job

    def roster(self, query=""):
        response = self.client.get(f"/events/roster?code={self.event.code}{query}")
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def deliveries(self, query=""):
        return {
            item["name"]: item["invitationDelivery"] for item in self.roster(query)["participants"]
        }
