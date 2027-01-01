from django.core import mail

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.mail.services import dispatch_due_email_jobs, enqueue_email_job
from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.invitations_roster.fixtures import RosterInvitationApiCase


class SendTests(RosterInvitationApiCase):
    def test_send_to_selected_queues_skips_already_sent_and_resends_on_request(self):
        ada = self.add_person("Ada", "ada@example.com")
        grace = self.add_person("Grace", "grace@example.com")
        self.assertEqual(
            self.roster_statuses(),
            {"ada@example.com": "not_sent", "grace@example.com": "not_sent"},
        )

        first = self.send([ada.pk, str(grace.member_id)])
        self.assertEqual(first.status_code, 202, first.data)
        self.assertEqual(first.data["requestedCount"], 2)
        self.assertEqual(first.data["queuedCount"], 2)
        self.assertEqual(first.data["skippedCount"], 0)
        self.assertFalse(first.data["idempotent"])
        self.assertEqual(first.data["deliveryRequest"]["operation"], "invitation")
        self.assertEqual(first.data["deliveryRequest"]["recipientCount"], 2)
        self.assertEqual(first.data["deliveryRequest"]["enqueued"], 2)
        self.assertEqual(first.data["deliveryRequest"]["delivery"]["pending"], 2)
        jobs = EmailDeliveryJob.objects.filter(
            event=self.event,
            message_type=EmailMessageLog.MessageType.INVITATION,
        )
        self.assertEqual(
            sorted(jobs.values_list("recipient", flat=True)),
            ["ada@example.com", "grace@example.com"],
        )
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(
            self.roster_statuses(),
            {"ada@example.com": "not_sent", "grace@example.com": "not_sent"},
        )

        in_flight = self.send([ada.pk, grace.pk])
        self.assertEqual(in_flight.status_code, 202, in_flight.data)
        self.assertEqual(in_flight.data["requestedCount"], 2)
        self.assertEqual(in_flight.data["queuedCount"], 0)
        self.assertEqual(in_flight.data["skippedCount"], 2)
        self.assertEqual(in_flight.data["deliveryRequest"]["recipientCount"], 0)
        self.assertEqual(in_flight.data["deliveryRequest"]["enqueued"], 0)
        self.assertEqual(jobs.count(), 2)
        self.assertEqual(EmailDeliveryRequest.objects.filter(event=self.event).count(), 2)
        roster = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(
            roster.data["latestDeliveryRequest"]["id"],
            first.data["deliveryRequest"]["id"],
        )

        dispatched = dispatch_due_email_jobs(limit=10)
        self.assertEqual(dispatched["sent"], 2)
        self.assertEqual(
            {message.to[0] for message in mail.outbox},
            {"ada@example.com", "grace@example.com"},
        )
        self.assertEqual(
            EventInvitation.objects.filter(event=self.event, first_sent_at__isnull=False).count(),
            2,
        )
        self.assertEqual(
            self.roster_statuses(),
            {"ada@example.com": "sent", "grace@example.com": "sent"},
        )

        already_sent = self.send([ada.pk, grace.pk], resend=False)
        self.assertEqual(already_sent.status_code, 202, already_sent.data)
        self.assertEqual(already_sent.data["queuedCount"], 0)
        self.assertEqual(already_sent.data["skippedCount"], 2)
        self.assertEqual(jobs.count(), 2)

        resent = self.send([ada.pk, grace.pk], resend=True)
        self.assertEqual(resent.status_code, 202, resent.data)
        self.assertEqual(resent.data["requestedCount"], 2)
        self.assertEqual(resent.data["queuedCount"], 2)
        self.assertEqual(resent.data["skippedCount"], 0)
        self.assertEqual(resent.data["deliveryRequest"]["delivery"]["pending"], 2)
        self.assertEqual(jobs.count(), 4)
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 2)
        self.assertEqual(len(mail.outbox), 4)

    def test_failed_deliveries_are_requeued_while_in_flight_jobs_are_skipped(self):
        ada = self.add_person("Ada", "ada@example.com")
        invitation = EventInvitation.objects.get(event=self.event, member=ada.member)
        initial = self.send([ada.pk])
        self.assertEqual(initial.status_code, 202, initial.data)
        self.assertEqual(initial.data["queuedCount"], 1)
        jobs = EmailDeliveryJob.objects.filter(invitation=invitation)

        for status in [
            EmailDeliveryJob.Status.PENDING,
            EmailDeliveryJob.Status.PROCESSING,
            EmailDeliveryJob.Status.RETRY,
        ]:
            with self.subTest(status=status):
                jobs.update(status=status)
                skipped = self.send([ada.pk])
                self.assertEqual(skipped.status_code, 202, skipped.data)
                self.assertEqual(skipped.data["requestedCount"], 1)
                self.assertEqual(skipped.data["queuedCount"], 0)
                self.assertEqual(skipped.data["skippedCount"], 1)
                self.assertEqual(jobs.count(), 1)

        expected_jobs = 1
        for status in [
            EmailDeliveryJob.Status.PERMANENT_FAILURE,
            EmailDeliveryJob.Status.UNCERTAIN,
            EmailDeliveryJob.Status.CANCELED,
        ]:
            with self.subTest(status=status):
                jobs.update(status=status)
                requeued = self.send([ada.pk])
                self.assertEqual(requeued.status_code, 202, requeued.data)
                self.assertEqual(requeued.data["queuedCount"], 1)
                self.assertEqual(requeued.data["skippedCount"], 0)
                expected_jobs += 1
                self.assertEqual(jobs.count(), expected_jobs)
                self.assertEqual(
                    jobs.filter(status=EmailDeliveryJob.Status.PENDING).count(),
                    1,
                )

        jobs.update(status=EmailDeliveryJob.Status.CANCELED)
        enqueue_email_job(
            idempotency_key="roster-invitations-reminder",
            message_type=EmailMessageLog.MessageType.REMINDER,
            recipient="ada@example.com",
            subject="Reminder",
            body="reminder",
            message_id="<roster-invitations-reminder@releviz.local>",
            event=self.event,
            invitation=invitation,
        )
        reminder_only = self.send([ada.pk])
        self.assertEqual(reminder_only.status_code, 202, reminder_only.data)
        self.assertEqual(reminder_only.data["queuedCount"], 1)
        invitation.refresh_from_db()
        self.assertIsNone(invitation.first_sent_at)
        self.assertEqual(self.roster_statuses(), {"ada@example.com": "not_sent"})
