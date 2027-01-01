from unittest.mock import patch

from apps.authn.models import ContactEmail
from apps.authn.tests.support.contacts import ContactEmailCrudCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class VerificationTests(ContactEmailCrudCase):
    # ── List ─────────────────────────────────────────────
    def test_list_contact_emails_excludes_primary(self, _mock_code, _mock_send):
        response = self.client.get("/authn/contact-emails/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 0)

    def test_create_sends_verification_code(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/contact-emails/",
            {
                "email_address": "secondary@example.com",
                "email_type": "secondary",
                "subscribe": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.data["verified"])
        self.assertEqual(response.data["email_address"], "secondary@example.com")
        self.assertEqual(response.data["email_type"], "secondary")
        self.assertTrue(response.data["subscribe"])
        mock_send.assert_called_once()

    def test_create_rejects_duplicate_member_email(self, _mock_code, _mock_send):
        response = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "primary@example.com"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_create_rejects_duplicate_contact_email(self, _mock_code, _mock_send):
        ContactEmail.objects.create(
            member=self.other_member,
            email_address="taken@example.com",
            email_type="other",
            verified=True,
        )
        response = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "taken@example.com"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_create_rejects_primary_type(self, _mock_code, _mock_send):
        response = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "new@example.com", "email_type": "primary"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_verify_code_marks_verified(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "verify-me@example.com"},
            format="json",
        )
        contact_id = create_resp.data["id"]

        verify_resp = self.client.post(
            f"/authn/contact-emails/{contact_id}/verify-code/",
            {"code": "654321"},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, 200)
        self.assertTrue(verify_resp.data["verified"])

        contact = ContactEmail.objects.get(pk=contact_id)
        self.assertTrue(contact.verified)

    def test_verify_code_rejects_wrong_code(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "wrong-code@example.com"},
            format="json",
        )
        contact_id = create_resp.data["id"]

        verify_resp = self.client.post(
            f"/authn/contact-emails/{contact_id}/verify-code/",
            {"code": "000000"},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, 400)
