import uuid
from datetime import UTC, datetime, timedelta

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.tests.api_operations.fixtures import ScaleOperationApiCase


class FinalizationTests(ScaleOperationApiCase):
    def test_final_request_and_reopen_cancellation_are_trackable_and_calendar_downloads(self):
        target_date = (timezone.now() + timedelta(days=2)).date()
        self.event.day_selection_type = "specific_dates"
        self.event.specific_dates = [target_date.isoformat()]
        self.event.days = []
        self.event.save(
            update_fields=["day_selection_type", "specific_dates", "days", "updated_at"]
        )
        self.import_roster([("Final", "final-scale@example.com")])
        participant = self.event.participants.get()
        participant.availability_inperson = [1, 1]
        participant.submitted = True
        participant.save(update_fields=["availability_inperson", "submitted", "updated_at"])
        invitation = self.event.invitations.get()
        invitation.first_sent_at = timezone.now()
        invitation.save(update_fields=["first_sent_at", "updated_at"])
        self.event.refresh_from_db()

        starts_at = datetime.combine(target_date, datetime.min.time(), tzinfo=UTC) + timedelta(
            hours=9
        )
        ends_at = starts_at + timedelta(minutes=30)
        confirmed = self.client.put(
            f"/events/finalization?code={self.event.code}",
            {
                "startsAt": starts_at.isoformat(),
                "endsAt": ends_at.isoformat(),
                "channel": "inperson",
                "location": "Room 100",
                "expectedVersion": self.event.version,
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(confirmed.status_code, 202, confirmed.data)
        confirmation_request = EmailDeliveryRequest.objects.get(
            pk=confirmed.data["deliveryRequestId"]
        )
        self.assertEqual(
            confirmation_request.operation,
            EmailDeliveryRequest.Operation.FINAL_CONFIRMATION,
        )
        self.assertEqual(confirmation_request.jobs.count(), 1)
        confirmation_request.jobs.update(
            status=EmailDeliveryJob.Status.SENT,
            sent_at=timezone.now(),
        )

        calendar = self.client.get(f"/events/finalization/calendar?code={self.event.code}")
        self.assertEqual(calendar.status_code, 200)
        self.assertIn("METHOD:REQUEST", calendar.content.decode())

        self.event.refresh_from_db()
        reopened = self.client.put(
            f"/events/lifecycle?code={self.event.code}",
            {
                "status": "active",
                "expectedVersion": self.event.version,
                "responseDeadline": None,
            },
            format="json",
        )
        self.assertEqual(reopened.status_code, 202, reopened.data)
        cancellation_request = EmailDeliveryRequest.objects.get(
            pk=reopened.data["cancellationDeliveryRequestId"]
        )
        self.assertEqual(
            cancellation_request.operation,
            EmailDeliveryRequest.Operation.FINAL_CANCELLATION,
        )
        self.assertEqual(cancellation_request.jobs.count(), 1)
        cancellation = cancellation_request.jobs.get()
        self.assertIn("METHOD:CANCEL", cancellation.attachments[0]["content"])

    def test_import_queues_one_thousand_invitations_without_sending_them(self):
        rows = [(f"Person {index}", f"person-{index}@example.com") for index in range(1000)]
        committed = self.import_roster(rows)

        delivery_request = EmailDeliveryRequest.objects.get(
            pk=committed.data["deliveryRequest"]["id"]
        )
        self.assertEqual(delivery_request.recipient_count, 1000)
        self.assertEqual(delivery_request.jobs.count(), 1000)
        self.assertEqual(
            delivery_request.jobs.filter(status=EmailDeliveryJob.Status.PENDING).count(),
            1000,
        )
        self.assertEqual(EmailMessageLog.objects.count(), 0)
