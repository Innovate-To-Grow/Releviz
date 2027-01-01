from django.core import mail

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_email_job
from apps.scheduling.models import FinalizationRequest
from apps.scheduling.tests.finalization_api.fixtures import FinalizationApiCase


class ConfirmTests(FinalizationApiCase):
    def test_preview_and_confirmation_validation_permissions_and_delivery(self):
        self.authenticate(self.other)
        self.assertEqual(
            self.client.post("/events/finalization/preview", {}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/events/finalization/preview?code=NOPE",
                self.payload,
                format="json",
            ).status_code,
            404,
        )
        denied = self.client.post(
            f"/events/finalization/preview?code={self.event.code}",
            self.payload,
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

        self.authenticate(self.organizer)
        for payload in (
            {**self.payload, "startsAt": None},
            {**self.payload, "startsAt": "bad"},
            {**self.payload, "startsAt": "2026-07-20T09:00:00"},
            {**self.payload, "endsAt": None},
            {**self.payload, "channel": "phone"},
        ):
            with self.subTest(payload=payload):
                response = self.client.post(
                    f"/events/finalization/preview?code={self.event.code}",
                    payload,
                    format="json",
                )
                self.assertEqual(response.status_code, 400)

        preview = self.client.post(
            f"/events/finalization/preview?code={self.event.code}",
            self.payload,
            format="json",
        )
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.data["attendance"]["availableParticipantTotal"], 1)
        self.assertEqual(preview.data["proposedMeeting"]["timezone"], "UTC")

        self.assertEqual(
            self.client.put("/events/finalization", {}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.put(
                f"/events/finalization?code={self.event.code}",
                self.payload,
                format="json",
            ).status_code,
            428,
        )
        self.assertEqual(self.confirm(expectedVersion=True).status_code, 428)
        self.assertEqual(self.confirm(idempotencyKey="bad").status_code, 400)
        self.assertEqual(self.confirm(startsAt=None).status_code, 400)
        self.assertEqual(self.confirm(endsAt=None).status_code, 400)

        confirmed = self.confirm()
        self.assertEqual(confirmed.status_code, 202)
        self.assertFalse(confirmed.data["idempotent"])
        self.assertEqual(confirmed.data["event"]["status"], "finalized")
        self.assertEqual(confirmed.data["delivery"]["pending"], 1)
        self.assertEqual(confirmed.data["delivery"]["sent"], 0)
        confirmation_job = EmailDeliveryJob.objects.get()
        self.assertEqual(confirmation_job.status, EmailDeliveryJob.Status.PENDING)
        dispatch_email_job(confirmation_job.pk)
        self.assertEqual(len(mail.outbox), 1)
        confirmation_html = mail.outbox[0].alternatives[0].content
        self.assertIn("/brand/releviz-logo.png", confirmation_html)
        self.assertIn("Meeting confirmed", confirmation_html)
        self.assertIn("View event", confirmation_html)
        self.assertIn("METHOD:REQUEST", mail.outbox[0].attachments[0][1])
        self.assertEqual(
            EmailMessageLog.objects.get(
                message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION
            ).delivery_job_id,
            EmailDeliveryJob.objects.get().pk,
        )

        self.event.refresh_from_db()
        key = str(FinalizationRequest.objects.first().idempotency_key)
        repeated = self.confirm(expectedVersion=1, idempotencyKey=key)
        self.assertEqual(repeated.status_code, 202)
        self.assertTrue(repeated.data["idempotent"])
        self.assertEqual(EmailDeliveryJob.objects.count(), 1)

        changed = self.confirm(
            expectedVersion=self.event.version,
            startsAt="2026-07-20T10:00:00+00:00",
            endsAt="2026-07-20T12:00:00+00:00",
        )
        self.assertEqual(changed.status_code, 409)
