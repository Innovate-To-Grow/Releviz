from django.test import override_settings

from apps.authn.models import ContactEmail
from apps.authn.tests.admin_inlines.fixtures import MemberAdminInlineUUIDSubmitCase


@override_settings(ROOT_URLCONF="config.urls", ADMIN_REQUIRE_CONFIRMATION=False)
class IdentifiersTests(MemberAdminInlineUUIDSubmitCase):
    def test_add_contact_email_with_none_id_does_not_crash(self):
        """Adding a new inline row sends id='None' — must not produce UUID error."""
        self.client.force_login(self.admin)
        data = self._build_post_data(
            {
                "contact_emails-TOTAL_FORMS": "1",
                "contact_emails-INITIAL_FORMS": "0",
                "contact_emails-0-id": "None",
                "contact_emails-0-member": "None",
                "contact_emails-0-email_address": "new@example.com",
                "contact_emails-0-email_type": "primary",
                "contact_emails-0-verified": "",
                "contact_emails-0-subscribe": "on",
            }
        )
        resp = self.client.post(self._change_url(), data)
        content = resp.content.decode() if resp.status_code == 200 else ""
        self.assertNotIn("is not a valid UUID", content)

    def test_edit_existing_primary_status_with_valid_uuid_works(self):
        """Operational status fields remain editable on a primary email."""
        email = ContactEmail.objects.create(
            member=self.target,
            email_address="existing@example.com",
            email_type="primary",
            verified=False,
        )
        self.client.force_login(self.admin)
        data = self._build_post_data(
            {
                "contact_emails-TOTAL_FORMS": "1",
                "contact_emails-INITIAL_FORMS": "1",
                "contact_emails-0-id": str(email.pk),
                "contact_emails-0-member": str(self.target.pk),
                "contact_emails-0-email_address": "existing@example.com",
                "contact_emails-0-email_type": "primary",
                "contact_emails-0-verified": "on",
                "contact_emails-0-subscribe": "on",
            }
        )
        resp = self.client.post(self._change_url(), data)
        content = resp.content.decode() if resp.status_code == 200 else ""
        self.assertNotIn("is not a valid UUID", content)
        email.refresh_from_db()
        self.assertEqual(email.email_type, "primary")
        self.assertTrue(email.verified)
