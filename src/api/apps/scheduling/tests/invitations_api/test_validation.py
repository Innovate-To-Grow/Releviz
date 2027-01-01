import uuid
from unittest.mock import patch

from django.core import mail
from django.test import override_settings

from apps.mail.models import EmailDeliveryJob
from apps.mail.services import dispatch_email_job, retry_uncertain_email_job
from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.invitations_api.fixtures import InvitationApiCase
from apps.scheduling.tests.invitations_service.fixtures import request_payload


class ValidationTests(InvitationApiCase):
    def test_invitation_api_validation_replay_and_durable_provider_failure(self):
        self.authenticate(self.participant)
        forbidden = self.client.get(self.invitation_url())
        self.assertEqual(forbidden.status_code, 403)
        self.assertEqual(self.client.get("/events/invitations").status_code, 400)
        self.assertEqual(self.client.get("/events/invitations?code=NOPE").status_code, 404)

        self.authenticate(self.organizer)
        self.assertEqual(
            self.client.post(
                "/events/invitations",
                request_payload(["a@example.com"]),
                format="json",
            ).status_code,
            400,
        )
        missing_key = self.client.post(
            self.invitation_url(),
            {"emails": ["a@example.com"]},
            format="json",
        )
        self.assertEqual(missing_key.status_code, 400)
        self.assertIn("idempotencyKey", missing_key.data["error"])
        invalid = self.client.post(
            self.invitation_url(),
            request_payload(["bad"]),
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        empty = self.client.post(
            self.invitation_url(),
            request_payload([]),
            format="json",
        )
        self.assertEqual(empty.status_code, 400)
        too_long = self.client.post(
            self.invitation_url(),
            request_payload(["a@example.com"], message="x" * 1001),
            format="json",
        )
        self.assertEqual(too_long.status_code, 400)
        with override_settings(INVITATION_MAX_BATCH_SIZE=1):
            too_many = self.client.post(
                self.invitation_url(),
                request_payload(["a@example.com", "b@example.com"]),
                format="json",
            )
        self.assertEqual(too_many.status_code, 400)
        self.assertIn("at most 1", too_many.data["error"])

        key = uuid.uuid4()
        payload = request_payload(
            ["participant@example.com", "manual@example.com"],
            key=key,
            message="Join",
        )
        sent = self.client.post(self.invitation_url(), payload, format="json")
        self.assertEqual(sent.status_code, 202)
        self.assertFalse(sent.data["idempotent"])
        self.assertEqual(sent.data["delivery"]["pending"], 2)
        self.assertEqual(sent.data["delivery"]["sent"], 0)
        self.assertEqual(sent.data["enqueued"], 2)
        self.assertEqual(sent.data["deduplicated"], 0)
        self.assertEqual(len(sent.data["invitations"]), 2)
        self.assertEqual(
            EventInvitation.objects.get(email="participant@example.com").member,
            self.participant,
        )
        listed = self.client.get(self.invitation_url())
        self.assertEqual(len(listed.data["invitations"]), 2)

        replay = self.client.post(self.invitation_url(), payload, format="json")
        self.assertEqual(replay.status_code, 202)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(EmailDeliveryJob.objects.count(), 2)
        self.assertEqual(len(mail.outbox), 0)

        conflict = self.client.post(
            self.invitation_url(),
            request_payload(["different@example.com"], key=key),
            format="json",
        )
        self.assertEqual(conflict.status_code, 409)

        resent = self.client.post(
            self.invitation_url(),
            request_payload(
                ["manual@example.com", "participant@example.com"],
                message="Join",
            ),
            format="json",
        )
        self.assertEqual(resent.status_code, 202)
        self.assertEqual(resent.data["enqueued"], 2)
        self.assertEqual(resent.data["deduplicated"], 0)
        self.assertEqual(len(mail.outbox), 0)

        failed = self.client.post(
            self.invitation_url(),
            request_payload(["again@example.com"]),
            format="json",
        )
        self.assertEqual(failed.status_code, 202)
        self.assertEqual(failed.data["delivery"]["pending"], 1)
        retry_job = EmailDeliveryJob.objects.get(recipient="again@example.com")
        self.assertEqual(retry_job.status, EmailDeliveryJob.Status.PENDING)
        with patch(
            "apps.mail.messages.transport.EmailMultiAlternatives.send",
            side_effect=TimeoutError("provider timeout"),
        ):
            dispatch_email_job(retry_job.pk)
        retry_job.refresh_from_db()
        self.assertEqual(retry_job.status, EmailDeliveryJob.Status.UNCERTAIN)
        self.assertIsNone(EventInvitation.objects.get(email="again@example.com").last_sent_at)

        self.assertTrue(retry_uncertain_email_job(retry_job.pk))
        self.assertEqual(
            dispatch_email_job(retry_job.pk)["status"],
            EmailDeliveryJob.Status.SENT,
        )
        self.assertIsNotNone(EventInvitation.objects.get(email="again@example.com").last_sent_at)
