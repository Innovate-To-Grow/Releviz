from django.test import override_settings

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.models import Event, Participant
from apps.scheduling.tests.api_retries.fixtures import FRONTEND, DeliveryRetryPreviewCase


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL="noreply@releviz.test")
class RecipientsTests(DeliveryRetryPreviewCase):
    def test_preview_counts_what_a_retry_would_do_and_shows_the_first_resend(self):
        delivery_request = self.invite_everyone()
        # Zoe's email failed but she has since left the roster; Ada's and
        # Bob's failed while they are still on it. Retries go in queue order.
        delivery_request.jobs.update(
            status=EmailDeliveryJob.Status.PERMANENT_FAILURE, last_error="rejected"
        )
        Participant.objects.filter(pk=self.people["Zoe"].pk).update(hidden=True)
        jobs = list(delivery_request.jobs.order_by("pk"))
        first_eligible = next(job for job in jobs if job.recipient != "zoe@example.com")
        invitation = first_eligible.invitation
        state = self.jobs_state(delivery_request)
        request_updated = EmailDeliveryRequest.objects.get(pk=delivery_request.pk).updated_at

        preview = self.preview(delivery_request)

        self.assertEqual(preview.status_code, 200, preview.data)
        self.assertIn("no-store", preview["Cache-Control"])
        self.assertEqual(self.jobs_state(delivery_request), state)
        self.assertEqual(
            EmailDeliveryRequest.objects.get(pk=delivery_request.pk).updated_at, request_updated
        )
        self.assertTrue(preview.data["preview"])
        self.assertEqual(preview.data["retryable"], 2)
        self.assertEqual(preview.data["obsolete"], 1)
        name = Participant.objects.get(member=invitation.member).participant_name
        self.assertEqual(preview.data["sample"], {"name": name, "email": invitation.email})
        email = preview.data["email"]
        self.assertEqual(email["to"], f"{name} <{invitation.email}>")
        self.assertEqual(email["subject"], first_eligible.subject)
        # The stored email, with the recipient's private link swapped out.
        token = str(invitation.access_token)
        self.assertIn(token, first_eligible.body)
        self.assertEqual(email["text"], first_eligible.body.replace(token, "preview"))
        self.assertEqual(email["html"], first_eligible.html_body.replace(token, "preview"))
        self.assertIn("invitation=preview", email["text"])
        self.assertNotIn(token, email["html"])

        retried = self.retry(delivery_request, {})
        self.assertEqual(retried.status_code, 202, retried.data)
        self.assertEqual(retried.data["retried"], preview.data["retryable"])
        self.assertEqual(retried.data["canceled"], preview.data["obsolete"])

        # Nothing failed is left, so there is nothing to preview.
        empty = self.preview(delivery_request)
        self.assertEqual(
            empty.data,
            {"preview": True, "retryable": 0, "obsolete": 0, "email": None, "sample": None},
        )

    def test_preview_of_a_request_that_is_no_longer_current(self):
        delivery_request = self.invite_everyone()
        delivery_request.jobs.update(status=EmailDeliveryJob.Status.PERMANENT_FAILURE)
        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])

        preview = self.preview(delivery_request)

        self.assertEqual(preview.status_code, 200, preview.data)
        self.assertEqual(preview.data["retryable"], 0)
        self.assertEqual(preview.data["obsolete"], 3)
        self.assertIsNone(preview.data["email"])
        self.assertEqual(
            delivery_request.jobs.filter(status=EmailDeliveryJob.Status.PERMANENT_FAILURE).count(),
            3,
        )
