from unittest.mock import patch

from apps.authn.models import ContactEmail
from apps.authn.tests.support.contacts import ContactEmailCrudCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class PromotionTests(ContactEmailCrudCase):
    def test_make_primary_swaps_types(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "new-primary@example.com"},
            format="json",
        )
        self.assertEqual(create_resp.status_code, 201)
        new_id = create_resp.data["id"]

        verify_resp = self.client.post(
            f"/authn/contact-emails/{new_id}/verify-code/",
            {"code": "654321"},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, 200)

        make_resp = self.client.post(f"/authn/contact-emails/{new_id}/make-primary/")
        self.assertEqual(make_resp.status_code, 200)
        self.assertEqual(make_resp.data["email_type"], "primary")
        self.assertEqual(make_resp.data["email_address"], "new-primary@example.com")

        old_primary = ContactEmail.objects.get(email_address="primary@example.com")
        self.assertEqual(old_primary.email_type, "secondary")

        profile_resp = self.client.get("/authn/profile/")
        self.assertEqual(profile_resp.status_code, 200)
        self.assertEqual(profile_resp.data["email"], "new-primary@example.com")
        self.assertEqual(str(profile_resp.data["primary_email_id"]), str(new_id))

    def test_make_primary_rejects_unverified(self, _mock_code, _mock_send):
        create_resp = self.client.post(
            "/authn/contact-emails/",
            {"email_address": "not-verified@example.com"},
            format="json",
        )
        contact_id = create_resp.data["id"]

        make_resp = self.client.post(f"/authn/contact-emails/{contact_id}/make-primary/")
        self.assertEqual(make_resp.status_code, 400)
        self.assertIn("detail", make_resp.data)

    def test_make_primary_idempotent_on_primary(self, _mock_code, _mock_send):
        primary = ContactEmail.objects.get(member=self.member, email_type="primary")
        make_resp = self.client.post(f"/authn/contact-emails/{primary.pk}/make-primary/")
        self.assertEqual(make_resp.status_code, 200)
        self.assertEqual(make_resp.data["email_type"], "primary")

    def test_make_primary_from_secondary_no_false_demotion(self, _mock_code, _mock_send):
        """Promoting the secondary itself should not trigger a spurious demotion to 'other'."""
        secondary = ContactEmail.objects.create(
            member=self.member,
            email_address="sec@example.com",
            email_type="secondary",
            verified=True,
        )

        make_resp = self.client.post(f"/authn/contact-emails/{secondary.pk}/make-primary/")
        self.assertEqual(make_resp.status_code, 200)
        self.assertEqual(make_resp.data["email_type"], "primary")

        old_primary = ContactEmail.objects.get(email_address="primary@example.com")
        self.assertEqual(old_primary.email_type, "secondary")

        # Only two emails — neither should be "other"
        self.assertEqual(
            ContactEmail.objects.filter(member=self.member, email_type="other").count(), 0
        )

    def test_make_primary_cascades_demotion_when_secondary_exists(self, _mock_code, _mock_send):
        # Setup: primary + secondary + verified other
        ContactEmail.objects.create(
            member=self.member,
            email_address="sec@example.com",
            email_type="secondary",
            verified=True,
        )
        third = ContactEmail.objects.create(
            member=self.member, email_address="third@example.com", email_type="other", verified=True
        )

        make_resp = self.client.post(f"/authn/contact-emails/{third.pk}/make-primary/")
        self.assertEqual(make_resp.status_code, 200)
        self.assertEqual(make_resp.data["email_type"], "primary")

        # Old primary → secondary, old secondary → other
        old_primary = ContactEmail.objects.get(email_address="primary@example.com")
        self.assertEqual(old_primary.email_type, "secondary")
        old_secondary = ContactEmail.objects.get(email_address="sec@example.com")
        self.assertEqual(old_secondary.email_type, "other")
