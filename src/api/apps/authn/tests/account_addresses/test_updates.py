from unittest.mock import patch

from apps.authn.models import ContactEmail
from apps.authn.tests.support.contacts import ContactEmailCrudCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class UpdatesTests(ContactEmailCrudCase):
    def test_update_type_and_subscribe(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "update-me@example.com", "email_type": "secondary"},
            format="json",
        )
        contact_id = create_resp.data["id"]

        patch_resp = self.client.patch(
            f"/authn/contact-emails/{contact_id}/",
            {"email_type": "other", "subscribe": True},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.data["email_type"], "other")
        self.assertTrue(patch_resp.data["subscribe"])

    def test_update_rejects_primary_type(self, _mock_code, _mock_send):
        contact = ContactEmail.objects.create(
            member=self.member,
            email_address="existing@example.com",
            email_type="secondary",
        )
        response = self.client.patch(
            f"/authn/contact-emails/{contact.pk}/",
            {"email_type": "primary"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_update_rejects_direct_primary_demotion(self, _mock_code, _mock_send):
        primary = ContactEmail.objects.get(member=self.member, email_type="primary")

        response = self.client.patch(
            f"/authn/contact-emails/{primary.pk}/",
            {"email_type": "other"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        primary.refresh_from_db()
        self.assertEqual(primary.email_type, "primary")

    def test_update_ignores_email_address(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "immutable@example.com"},
            format="json",
        )
        contact_id = create_resp.data["id"]

        patch_resp = self.client.patch(
            f"/authn/contact-emails/{contact_id}/",
            {"email_address": "changed@example.com", "subscribe": True},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.data["email_address"], "immutable@example.com")

    def test_delete_returns_204(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "delete-me@example.com"},
            format="json",
        )
        contact_id = create_resp.data["id"]

        delete_resp = self.client.delete(f"/authn/contact-emails/{contact_id}/")
        self.assertEqual(delete_resp.status_code, 204)

        self.assertFalse(ContactEmail.objects.filter(pk=contact_id).exists())
