import uuid
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone

from apps.authn.security import RateLimitDecision
from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.invitations_api.fixtures import InvitationApiCase
from apps.scheduling.tests.invitations_service.fixtures import request_payload


class FailuresTests(InvitationApiCase):
    def test_invitation_and_reminder_bulk_and_rate_controls(self):
        self.authenticate(self.organizer)

        EventInvitation.objects.create(
            event=self.event,
            email="existing@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        with override_settings(INVITATION_MAX_EVENT_RECIPIENTS=1):
            capped = self.client.post(
                self.invitation_url(),
                request_payload(["new@example.com"]),
                format="json",
            )
        self.assertEqual(capped.status_code, 400)

        EventInvitation.objects.create(
            event=self.event,
            email="second@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        with override_settings(REMINDER_MAX_RECIPIENTS=1):
            capped = self.client.post(
                self.reminder_url(),
                {"idempotencyKey": str(uuid.uuid4())},
                format="json",
            )
        self.assertEqual(capped.status_code, 400)

        denied = RateLimitDecision(allowed=False, retry_after=30)
        with patch(
            "apps.scheduling.endpoints.invitations.collection.consume_request_rate_limit",
            return_value=denied,
        ):
            limited = self.client.post(
                self.invitation_url(),
                request_payload(["one@example.com", "two@example.com"]),
                format="json",
            )
        self.assertEqual(limited.status_code, 429)

        with patch(
            "apps.scheduling.endpoints.invitations.reminders.consume_request_rate_limit",
            return_value=denied,
        ):
            limited = self.client.post(
                self.reminder_url(),
                {"idempotencyKey": str(uuid.uuid4())},
                format="json",
            )
        self.assertEqual(limited.status_code, 429)

        with patch(
            "apps.scheduling.endpoints.invitations.collection.consume_request_rate_limit",
            side_effect=[RateLimitDecision(allowed=True), denied],
        ):
            first = self.client.post(
                self.invitation_url(),
                request_payload(["allowed@example.com"]),
                format="json",
            )
            blocked = self.client.post(
                self.invitation_url(),
                request_payload(["blocked@example.com"]),
                format="json",
            )
        self.assertEqual(first.status_code, 202)
        self.assertEqual(blocked.status_code, 429)

    def test_disabled_reminders_create_an_auditable_empty_request(self):
        self.event.reminders_enabled = False
        self.event.save(update_fields=["reminders_enabled", "updated_at"])
        self.authenticate(self.organizer)
        response = self.client.post(
            self.reminder_url(),
            {"idempotencyKey": str(uuid.uuid4())},
            format="json",
        )
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.data["recipientCount"], 0)
        request_record = EmailDeliveryRequest.objects.get()
        self.assertEqual(request_record.recipient_count, 0)
        self.assertEqual(request_record.created_job_count, 0)
