import uuid

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.models import Event
from apps.scheduling.tests.api_operations.fixtures import ScaleOperationApiCase


class InvitationsTests(ScaleOperationApiCase):
    def test_import_auto_invites_and_delivery_failures_can_be_retried(self):
        committed = self.import_roster(
            [
                ("One", "launch-one@example.com"),
                ("Two", "launch-two@example.com"),
            ]
        )
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, Event.Status.ACTIVE)
        request_id = committed.data["deliveryRequest"]["id"]
        delivery_request = EmailDeliveryRequest.objects.get(pk=request_id)
        self.assertEqual(delivery_request.operation, EmailDeliveryRequest.Operation.INVITATION)
        self.assertEqual(delivery_request.jobs.count(), 2)
        self.assertEqual(
            delivery_request.jobs.filter(status=EmailDeliveryJob.Status.PENDING).count(),
            2,
        )
        self.assertEqual(EmailMessageLog.objects.count(), 0)

        progress = self.client.get(f"/events/delivery-requests/{request_id}")
        self.assertEqual(progress.status_code, 200)
        self.assertEqual(progress.data["deliveryRequest"]["delivery"]["pending"], 2)

        failed_job = delivery_request.jobs.first()
        failed_job.status = EmailDeliveryJob.Status.PERMANENT_FAILURE
        failed_job.attempt_count = failed_job.max_attempts
        failed_job.last_error = "provider rejected recipient"
        failed_job.save(update_fields=["status", "attempt_count", "last_error", "updated_at"])
        retried = self.client.post(f"/events/delivery-requests/{request_id}", {}, format="json")
        self.assertEqual(retried.status_code, 202)
        self.assertEqual(retried.data["retried"], 1)
        failed_job.refresh_from_db()
        self.assertEqual(failed_job.status, EmailDeliveryJob.Status.PENDING)
        self.assertEqual(failed_job.attempt_count, 0)

    def test_obsolete_invitation_delivery_request_is_canceled_instead_of_retried(self):
        committed = self.import_roster([("Obsolete", "obsolete-delivery@example.com")])
        delivery_request = EmailDeliveryRequest.objects.get(
            pk=committed.data["deliveryRequest"]["id"]
        )
        failed_job = delivery_request.jobs.get()
        failed_job.status = EmailDeliveryJob.Status.PERMANENT_FAILURE
        failed_job.attempt_count = failed_job.max_attempts
        failed_job.last_error = "provider rejected recipient"
        failed_job.locked_at = timezone.now()
        failed_job.lock_token = uuid.uuid4()
        failed_job.save(
            update_fields=[
                "status",
                "attempt_count",
                "last_error",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])

        retried = self.client.post(
            f"/events/delivery-requests/{delivery_request.pk}",
            {},
            format="json",
        )

        self.assertEqual(retried.status_code, 409, retried.data)
        self.assertEqual(retried.data["retried"], 0)
        self.assertEqual(retried.data["canceled"], 1)
        self.assertIn("no longer current", retried.data["error"])
        self.assertEqual(retried.data["deliveryRequest"]["delivery"]["canceled"], 1)
        failed_job.refresh_from_db()
        self.assertEqual(failed_job.status, EmailDeliveryJob.Status.CANCELED)
        self.assertEqual(
            failed_job.last_error,
            "This delivery request was superseded by the event's current state.",
        )
        self.assertIsNone(failed_job.locked_at)
        self.assertIsNone(failed_job.lock_token)

    def test_legacy_launch_route_is_removed(self):
        response = self.client.post(
            f"/events/launch?code={self.event.code}",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 404)
