from unittest.mock import patch

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member
from apps.authn.services.account.auth_email import claim_unclaimed_contact_email
from apps.authn.tests.support.email_codes import EmailCodeAccountCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class ClaimedContactsTests(EmailCodeAccountCase):
    def test_unified_email_auth_claims_unowned_subscriber_contact(self, _mock_code, _mock_send):
        ContactEmail.objects.create(
            email_address="subscriber@example.com",
            email_type="other",
            subscribe=True,
        )

        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "subscriber@example.com", "source": "event_registration"},
            format="json",
        )

        self.assertEqual(request_response.status_code, 202)
        self.assertEqual(
            ContactEmail.objects.filter(email_address="subscriber@example.com").count(), 1
        )
        contact = ContactEmail.objects.get(email_address="subscriber@example.com")
        pending = contact.member
        self.assertIsNotNone(pending)
        self.assertEqual(contact.email_type, "primary")
        self.assertFalse(contact.verified)
        self.assertTrue(contact.subscribe)
        self.assertFalse(pending.is_active)

        verify_response = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": "subscriber@example.com", "code": "654321"},
            format="json",
        )

        pending.refresh_from_db()
        contact.refresh_from_db()
        self.assertEqual(verify_response.status_code, 200)
        self.assertTrue(pending.is_active)
        self.assertTrue(contact.verified)
        self.assertTrue(contact.subscribe)

    def test_claim_unowned_subscriber_contact_does_not_overwrite_existing_claim(
        self, _mock_code, _mock_send
    ):
        first_member = Member.objects.create_user(password="FirstPass123!", is_active=False)
        second_member = Member.objects.create_user(password="SecondPass123!", is_active=False)
        contact = ContactEmail.objects.create(
            email_address="claim-race@example.com",
            email_type="other",
            subscribe=True,
        )

        first_claim = claim_unclaimed_contact_email(contact.email_address, member=first_member)
        second_claim = claim_unclaimed_contact_email(contact.email_address, member=second_member)

        contact.refresh_from_db()
        self.assertIsNotNone(first_claim)
        self.assertIsNone(second_claim)
        self.assertEqual(contact.member_id, first_member.pk)
        self.assertEqual(contact.email_type, "primary")
        self.assertFalse(contact.verified)

    def test_unified_email_auth_reuses_pending_member(self, _mock_code, _mock_send):
        pending = Member.objects.create_user(
            password="OldPass123!",
            is_active=False,
            first_name="Existing",
        )
        ContactEmail.objects.create(
            member=pending,
            email_address="pending-flow@example.com",
            email_type="primary",
            verified=False,
        )

        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "pending-flow@example.com"},
            format="json",
        )

        pending.refresh_from_db()
        self.assertEqual(request_response.status_code, 202)
        self.assertNotIn("flow", request_response.data)
        self.assertEqual(
            ContactEmail.objects.filter(email_address="pending-flow@example.com").count(), 1
        )
        self.assertEqual(pending.first_name, "Existing")

        verify_response = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": "pending-flow@example.com", "code": "654321"},
            format="json",
        )
        self.assertEqual(verify_response.status_code, 200)
        self.assertTrue(
            ContactEmail.objects.get(email_address="pending-flow@example.com").subscribe
        )

    def test_unified_email_auth_does_not_reactivate_disabled_verified_member(
        self, _mock_code, _mock_send
    ):
        disabled = Member.objects.create_user(
            password="OldPass123!",
            is_active=False,
            first_name="Disabled",
        )
        ContactEmail.objects.create(
            member=disabled,
            email_address="disabled@example.com",
            email_type="primary",
            verified=True,
        )

        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "disabled@example.com"},
            format="json",
        )
        verify_response = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": "disabled@example.com", "code": "654321"},
            format="json",
        )

        disabled.refresh_from_db()
        self.assertEqual(request_response.status_code, 202)
        self.assertEqual(verify_response.status_code, 400)
        self.assertFalse(disabled.is_active)
        self.assertFalse(
            EmailAuthChallenge.objects.filter(member=disabled, purpose="register").exists()
        )
