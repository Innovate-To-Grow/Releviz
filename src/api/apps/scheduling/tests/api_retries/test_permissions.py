from django.test import override_settings

from apps.mail.models import EmailDeliveryJob
from apps.scheduling.tests.api_retries.fixtures import FRONTEND, DeliveryRetryPreviewCase


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL="noreply@releviz.test")
class PermissionsTests(DeliveryRetryPreviewCase):
    def test_the_retry_url_never_answers_with_a_preview(self):
        """Asking the retry itself for a preview is refused, and nothing is sent again."""

        delivery_request = self.invite_everyone()
        delivery_request.jobs.update(status=EmailDeliveryJob.Status.PERMANENT_FAILURE)
        state = self.jobs_state(delivery_request)
        for flag in [True, "yes"]:
            with self.subTest(preview=flag):
                refused = self.retry(delivery_request, {"preview": flag})
                self.assertEqual(refused.status_code, 400, refused.data)
                self.assertEqual(
                    refused.data["error"],
                    f"Preview a retry with GET /events/delivery-requests/"
                    f"{delivery_request.pk}/retry-preview.",
                )
                self.assertEqual(self.jobs_state(delivery_request), state)
        # The preview URL only reads.
        self.assertEqual(
            self.client.post(
                f"/events/delivery-requests/{delivery_request.pk}/retry-preview", {}, format="json"
            ).status_code,
            405,
        )
        self.assertEqual(self.jobs_state(delivery_request), state)

        # An explicit false is a plain retry, and so is a body that is not an
        # object, which the retry has always ignored.
        retried = self.retry(delivery_request, {"preview": False})
        self.assertEqual(retried.status_code, 202, retried.data)
        self.assertEqual(retried.data["retried"], 3)
        delivery_request.jobs.update(status=EmailDeliveryJob.Status.PERMANENT_FAILURE)
        listed = self.retry(delivery_request, [{"preview": True}])
        self.assertEqual(listed.status_code, 202, listed.data)
        self.assertEqual(listed.data["retried"], 3)

    def test_preview_stays_private(self):
        delivery_request = self.invite_everyone()
        self.authenticate(self.outsider)
        self.assertEqual(self.preview(delivery_request).status_code, 404)
        self.authenticate(self.organizer)
        missing = self.client.get(
            f"/events/delivery-requests/{delivery_request.pk + 99}/retry-preview"
        )
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(missing.data, {"error": "Delivery request not found"})
