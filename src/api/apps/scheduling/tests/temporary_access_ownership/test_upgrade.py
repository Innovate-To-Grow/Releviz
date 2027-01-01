from unittest.mock import patch

from django.core.cache import cache
from rest_framework.test import APIClient

from apps.authn.models import ContactEmail
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.temporary_access_ownership.fixtures import ResponseOwnershipCase


class UpgradeTests(ResponseOwnershipCase):
    @patch("apps.authn.services.email.send_email.send_verification_email")
    @patch("apps.authn.services.verification.policy._random_code", return_value="654321")
    def test_upgrade_claims_every_participation(self, _random_code, _send):
        cache.clear()
        second = self.create_event("OWNED002")
        email = "upgrade@example.com"
        added = self.add_only(email, name="Upgrade Person")
        self.assertEqual(added.status_code, 201, added.data)
        self.assertEqual(added.data["participant"]["accountAccess"], "temporary")
        self.assertEqual(self.add_only(email, event=second, name="Upgrade Person").status_code, 201)
        member = ContactEmail.objects.get(email_address=email).member

        entered = self.organizer_write(member)
        self.assertEqual(entered.status_code, 200, entered.data)
        self.assertIsNone(EventInvitation.objects.get(event=self.event, member=member).accepted_at)
        before = {row.pk: row.updated_at for row in Participant.objects.filter(member=member)}

        auth_client = APIClient()
        requested = auth_client.post(
            "/authn/email-auth/request-code/",
            {
                "email": email,
                "source": "event_registration",
                "event": self.event.code,
                "next": f"/event?code={self.event.code}",
            },
            format="json",
        )
        self.assertEqual(requested.status_code, 202, requested.data)
        verified = auth_client.post(
            "/authn/email-auth/verify-code/",
            {"email": email, "code": "654321"},
            format="json",
        )
        self.assertEqual(verified.status_code, 200, verified.data)
        member.refresh_from_db()
        self.assertEqual(member.access_level, "full")

        rows = list(Participant.objects.filter(member=member))
        self.assertEqual(len(rows), 2)
        for row in rows:
            self.assertIsNotNone(row.response_claimed_at)
            self.assertGreater(row.updated_at, before[row.pk])
        self.assert_owned_denial(self.organizer_write(member, (1, 1)))
        self.assert_owned_denial(self.organizer_write(member, (1, 1), event=second))

        third = self.create_event("OWNED003")
        later = self.add_only(email, event=third, name="Upgrade Person")
        self.assertEqual(later.status_code, 201, later.data)
        self.assertEqual(later.data["participant"]["accountAccess"], "full")
        self.assertTrue(later.data["participant"]["canOrganizerEditAvailability"])
        self.assertEqual(self.organizer_write(member, event=third).status_code, 200)
