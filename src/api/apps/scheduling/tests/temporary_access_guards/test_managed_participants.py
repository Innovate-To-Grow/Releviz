import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model

from apps.authn.models import ContactEmail
from apps.authn.security import RateLimitDecision
from apps.scheduling.models import UserEvent
from apps.scheduling.services.invitations import ManagedParticipantError
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class ManagedParticipantsTests(TemporaryAccessEdgeFixture):
    def test_managed_participant_endpoint_validates_scope_and_service_errors(self):
        client = self.organizer_client()
        self.assertEqual(
            client.post("/events/participants/managed", {}, format="json").status_code, 400
        )
        self.assertEqual(
            client.post(
                "/events/participants/managed?code=UNKNOWN",
                {"name": "Name", "email": "name@example.com"},
                format="json",
            ).status_code,
            404,
        )
        with patch(
            "apps.scheduling.endpoints.participants.managed.create_or_reuse_managed_participant_and_send",
            side_effect=ManagedParticipantError("Organizer only", status_code=403),
        ):
            denied = client.post(
                f"/events/participants/managed?code={self.event.code}",
                {
                    "name": "Name",
                    "email": "name@example.com",
                    "idempotencyKey": str(uuid.uuid4()),
                },
                format="json",
            )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.data["error"], "Organizer only")

        quota_denied = RateLimitDecision(allowed=False, retry_after=9)
        with (
            patch(
                "apps.scheduling.endpoints.participants.managed.consume_request_rate_limit",
                return_value=quota_denied,
            ),
            patch(
                "apps.scheduling.endpoints.participants.managed.create_or_reuse_managed_participant_and_send"
            ) as create,
        ):
            throttled = client.post(
                f"/events/participants/managed?code={self.event.code}",
                {
                    "name": "New person",
                    "email": "new-person@example.com",
                    "idempotencyKey": str(uuid.uuid4()),
                },
                format="json",
            )
        self.assertEqual(throttled.status_code, 429)
        create.assert_not_called()

        with (
            patch(
                "apps.scheduling.endpoints.participants.managed.consume_request_rate_limit",
                return_value=quota_denied,
            ) as consume,
            patch(
                "apps.scheduling.endpoints.participants.managed.create_or_reuse_managed_participant_and_send"
            ) as create_and_send,
        ):
            add_only = client.post(
                f"/events/participants/managed?code={self.event.code}",
                {
                    "name": "New person",
                    "email": "new-person@example.com",
                    "idempotencyKey": str(uuid.uuid4()),
                    "sendInvitation": False,
                },
                format="json",
            )
        self.assertEqual(add_only.status_code, 201, add_only.data)
        self.assertIsNone(add_only.data["deliveryRequest"])
        self.assertEqual(add_only.data["autoInvitedCount"], 0)
        consume.assert_not_called()
        create_and_send.assert_not_called()
        self.assertTrue(
            self.event.participants.filter(member__email="new-person@example.com").exists()
        )

        invalid_add_only = client.post(
            f"/events/participants/managed?code={self.event.code}",
            {
                "name": "   ",
                "email": "nameless@example.com",
                "idempotencyKey": str(uuid.uuid4()),
                "sendInvitation": False,
            },
            format="json",
        )
        self.assertEqual(invalid_add_only.status_code, 400)
        self.assertEqual(invalid_add_only.data["error"], "Name is required.")
        self.assertFalse(self.event.invitations.filter(email="nameless@example.com").exists())

    def test_managed_participant_creation_rolls_back_when_result_dirty_marking_fails(self):
        client = self.organizer_client()
        email = "managed-atomicity@example.com"
        Member = get_user_model()
        baseline_member_count = Member.objects.count()
        baseline_participant_count = self.event.participants.count()
        baseline_user_event_count = UserEvent.objects.filter(event=self.event).count()

        with (
            patch(
                "apps.scheduling.endpoints.participants.managed.mark_event_results_dirty",
                side_effect=RuntimeError("result invalidation failed"),
            ) as mark_dirty,
            self.assertRaisesMessage(RuntimeError, "result invalidation failed"),
        ):
            client.post(
                f"/events/participants/managed?code={self.event.code}",
                {
                    "name": "Managed Atomicity",
                    "email": email,
                    "idempotencyKey": str(uuid.uuid4()),
                },
                format="json",
            )

        mark_dirty.assert_called_once()
        self.assertEqual(Member.objects.count(), baseline_member_count)
        self.assertEqual(self.event.participants.count(), baseline_participant_count)
        self.assertEqual(
            UserEvent.objects.filter(event=self.event).count(),
            baseline_user_event_count,
        )
        self.assertFalse(ContactEmail.objects.filter(email_address=email).exists())
        self.assertFalse(self.event.invitations.filter(email=email).exists())
