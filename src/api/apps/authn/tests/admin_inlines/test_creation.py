from django.contrib import admin
from django.test import override_settings

from apps.authn.forms.member import MemberCreationForm
from apps.authn.models import ContactEmail, Member
from apps.authn.tests.admin_inlines.fixtures import MemberAdminInlineUUIDSubmitCase


@override_settings(ROOT_URLCONF="config.urls", ADMIN_REQUIRE_CONFIRMATION=False)
class CreationTests(MemberAdminInlineUUIDSubmitCase):
    def test_empty_string_id_does_not_crash(self):
        """Some browsers may send an empty string instead of 'None'."""
        self.client.force_login(self.admin)
        data = self._build_post_data(
            {
                "contact_emails-TOTAL_FORMS": "1",
                "contact_emails-INITIAL_FORMS": "0",
                "contact_emails-0-id": "",
                "contact_emails-0-member": "",
                "contact_emails-0-email_address": "empty-id@example.com",
                "contact_emails-0-email_type": "primary",
                "contact_emails-0-verified": "",
                "contact_emails-0-subscribe": "on",
            }
        )
        resp = self.client.post(self._change_url(), data)
        content = resp.content.decode() if resp.status_code == 200 else ""
        self.assertNotIn("is not a valid UUID", content)

    def test_add_member_with_contact_email_none_id_creates_member(self):
        """Adding a member with a new email inline must tolerate id='None'."""
        self.client.force_login(self.admin)
        email = "admin-add-inline@example.com"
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
            "contact_emails-0-email_address": email,
            "contact_emails-0-email_type": "primary",
            "contact_emails-0-verified": "on",
            "contact_emails-0-subscribe": "on",
            "_save": "Save",
        }

        resp = self.client.post("/admin/authn/member/add/", data)
        content = resp.content.decode() if resp.status_code == 200 else ""

        self.assertNotIn("is not a valid UUID", content)
        self.assertEqual(resp.status_code, 302)
        contact = ContactEmail.objects.get(email_address=email)
        self.assertEqual(contact.email_type, "primary")
        self.assertTrue(contact.verified)
        self.assertEqual(contact.member.first_name, "Monique")
        self.assertEqual(contact.member.last_name, "Hampton")

    def test_save_new_member_with_none_string_id_generates_uuid(self):
        """Admin save must tolerate third-party widgets assigning id='None'."""
        member_admin = admin.site._registry[Member]
        member = Member(first_name="None", last_name="Id", is_active=True)
        member.id = "None"

        member_admin.save_model(request=None, obj=member, form=None, change=False)

        saved = Member.objects.get(pk=member.pk)
        self.assertEqual(saved.first_name, "None")
        self.assertNotEqual(str(saved.pk), "None")

    def test_save_form_assigns_uuid_before_inline_formsets(self):
        """Admin add must assign a UUID before Django validates inline rows."""
        member_admin = admin.site._registry[Member]
        form = MemberCreationForm(data={"password1": "", "password2": ""})
        self.assertTrue(form.is_valid(), form.errors)

        member = member_admin.save_form(request=None, form=form, change=False)

        self.assertIsNotNone(member.pk)
        self.assertNotEqual(str(member.pk), "None")
