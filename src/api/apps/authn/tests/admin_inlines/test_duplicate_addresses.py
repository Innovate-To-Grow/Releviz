from django.test import override_settings

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.admin_inlines.fixtures import MemberAdminInlineUUIDSubmitCase


@override_settings(ROOT_URLCONF="config.urls", ADMIN_REQUIRE_CONFIRMATION=False)
class DuplicateAddressesTests(MemberAdminInlineUUIDSubmitCase):
    def test_change_member_rejects_contact_email_owned_by_other_member(self):
        """Admin inline must not move another member's email onto this member."""
        other = Member.objects.create_user(
            password="other123",
            first_name="Other",
            last_name="User",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=other,
            email_address="claimed@example.com",
            email_type="primary",
            verified=True,
        )
        self.client.force_login(self.admin)
        data = self._build_post_data(
            {
                "contact_emails-TOTAL_FORMS": "1",
                "contact_emails-INITIAL_FORMS": "0",
                "contact_emails-0-id": "None",
                "contact_emails-0-member": "None",
                "contact_emails-0-email_address": "CLAIMED@example.com",
                "contact_emails-0-email_type": "primary",
                "contact_emails-0-verified": "on",
                "contact_emails-0-subscribe": "on",
            }
        )

        resp = self.client.post(self._change_url(), data)

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "This email address is already assigned to another member.")
        self.assertFalse(
            ContactEmail.objects.filter(
                member=self.target, email_address__iexact="claimed@example.com"
            ).exists()
        )

    def test_add_member_rejects_contact_email_owned_by_other_member(self):
        """Admin add page must reject a new member with another member's email."""
        other = Member.objects.create_user(
            password="other123",
            first_name="Other",
            last_name="User",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=other,
            email_address="claimed-add@example.com",
            email_type="primary",
            verified=True,
        )
        self.client.force_login(self.admin)
        data = {
            "password1": "",
            "password2": "",
            "first_name": "Monique",
            "middle_name": "",
            "last_name": "Hampton",
            "is_active": "on",
            "contact_emails-TOTAL_FORMS": "1",
            "contact_emails-INITIAL_FORMS": "0",
            "contact_emails-MIN_NUM_FORMS": "0",
            "contact_emails-MAX_NUM_FORMS": "1000",
            "contact_emails-0-id": "None",
            "contact_emails-0-member": "None",
            "contact_emails-0-email_address": "CLAIMED-ADD@example.com",
            "contact_emails-0-email_type": "primary",
            "contact_emails-0-verified": "on",
            "contact_emails-0-subscribe": "on",
            "_save": "Save",
        }

        resp = self.client.post("/admin/authn/member/add/", data)

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "This email address is already assigned to another member.")
        self.assertFalse(Member.objects.filter(first_name="Monique", last_name="Hampton").exists())
        self.assertEqual(
            ContactEmail.objects.filter(email_address__iexact="claimed-add@example.com").count(), 1
        )
