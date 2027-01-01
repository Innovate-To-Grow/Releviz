import uuid

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.tests.roster_delivery.fixtures import RosterDeliveryOverviewCase


class InvitationsTests(RosterDeliveryOverviewCase):
    def test_invitation_delivery_follows_the_latest_invitation_job(self):
        ada = self.add_person("Ada", "ada@example.com")
        self.assertEqual(self.deliveries(), {"Ada": None})
        invitation = self.invitation_for(ada)

        expectations = [
            (EmailDeliveryJob.Status.PENDING, "queued"),
            (EmailDeliveryJob.Status.PROCESSING, "queued"),
            (EmailDeliveryJob.Status.RETRY, "queued"),
            (EmailDeliveryJob.Status.PERMANENT_FAILURE, "failed"),
            (EmailDeliveryJob.Status.SENT, None),
            (EmailDeliveryJob.Status.UNCERTAIN, None),
            (EmailDeliveryJob.Status.CANCELED, None),
        ]
        job = self.add_job(invitation, EmailDeliveryJob.Status.PENDING)
        for status, expected in expectations:
            with self.subTest(status=status):
                EmailDeliveryJob.objects.filter(pk=job.pk).update(status=status)
                self.assertEqual(self.deliveries()["Ada"], expected)

        # Only the newest invitation job counts: a fresh send after a failure
        # is queued, and a reminder job says nothing about the invitation.
        EmailDeliveryJob.objects.filter(pk=job.pk).update(
            status=EmailDeliveryJob.Status.PERMANENT_FAILURE
        )
        self.assertEqual(self.deliveries()["Ada"], "failed")
        newer = self.add_job(invitation, EmailDeliveryJob.Status.PENDING)
        self.assertEqual(self.deliveries()["Ada"], "queued")
        EmailDeliveryJob.objects.filter(pk=newer.pk).update(status=EmailDeliveryJob.Status.SENT)
        self.add_job(
            invitation,
            EmailDeliveryJob.Status.PENDING,
            message_type=EmailMessageLog.MessageType.REMINDER,
        )
        self.assertEqual(self.deliveries()["Ada"], None)

        # The per-person schedule read carries the same value.
        schedule = self.client.get(f"/events/roster/{ada.pk}/schedule?code={self.event.code}")
        self.assertEqual(schedule.status_code, 200, schedule.data)
        self.assertIsNone(schedule.data["participant"]["invitationDelivery"])

    def test_queued_and_failed_filters_select_on_delivery_state(self):
        ada = self.add_person("Ada", "ada@example.com")
        grace = self.add_person("Grace", "grace@example.com")
        self.add_person("Hal", "hal@example.com")
        self.add_job(self.invitation_for(ada), EmailDeliveryJob.Status.RETRY)
        self.add_job(self.invitation_for(grace), EmailDeliveryJob.Status.PERMANENT_FAILURE)

        self.assertEqual(self.deliveries("&invitationStatus=queued"), {"Ada": "queued"})
        self.assertEqual(self.deliveries("&invitationStatus=failed"), {"Grace": "failed"})
        self.assertEqual(
            self.deliveries("&invitationStatus=not_sent"),
            {"Ada": "queued", "Grace": "failed", "Hal": None},
        )
        # Stats follow the filter; the overall block never does.
        filtered = self.roster("&invitationStatus=failed")
        self.assertEqual(filtered["stats"]["total"], 1)
        self.assertEqual(filtered["pagination"]["total"], 1)
        self.assertEqual(filtered["overall"]["total"], 3)

        # The same values work in the bulk selector's filter.
        bulk = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "filter": {"invitationStatus": "failed"},
                "updates": {"group": "Bounced"},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(bulk.status_code, 200, bulk.data)
        self.assertEqual(bulk.data["matchedCount"], 1)
        grace.refresh_from_db()
        self.assertEqual(list(grace.groups.values_list("name", flat=True)), ["Bounced"])
