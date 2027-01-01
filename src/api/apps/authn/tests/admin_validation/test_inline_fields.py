from __future__ import annotations

from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings

from apps.authn.models import ContactEmail, Member


class NoneSafeFieldTests(SimpleTestCase):
    def test_uuid_field_treats_none_string_as_empty(self):
        """NoneSafeUUIDField.to_python('None') -> None."""
        from apps.authn.admin.inlines import NoneSafeUUIDField

        field = NoneSafeUUIDField()
        self.assertIsNone(field.to_python("None"))
        self.assertIsNone(field.to_python(""))
        self.assertIsNone(field.to_python(None))

    def test_uuid_field_parses_real_uuid(self):
        """A genuine UUID string falls through to super().to_python."""
        import uuid

        from apps.authn.admin.inlines import NoneSafeUUIDField

        value = uuid.uuid4()
        field = NoneSafeUUIDField()
        self.assertEqual(field.to_python(str(value)), value)


class NoneSafeInlineForeignKeyFieldTests(TestCase):
    def test_inline_fk_field_treats_none_string_as_empty(self):
        """NoneSafeInlineForeignKeyField.clean('None') normalizes to None."""
        from django.core.exceptions import ValidationError

        from apps.authn.admin.inlines import NoneSafeInlineForeignKeyField

        parent = Member.objects.create_user(password="x", first_name="P", last_name="Q")
        field = NoneSafeInlineForeignKeyField(parent_instance=parent, to_field="pk")
        self.assertIs(field.clean("None"), parent)
        with self.assertRaises(ValidationError):
            field.clean("not-the-parent-pk")


class UUIDInlineMixinTests(TestCase):
    def test_formfield_for_uuid_dbfield_gets_none_safe_class(self):
        """Formfield_for_dbfield reclasses a UUIDField to NoneSafeUUIDField."""
        from django.contrib.admin.sites import AdminSite

        from apps.authn.admin.inlines import ContactEmailInline, NoneSafeUUIDField
        from apps.authn.models import ContactEmail as _ContactEmail

        inline = ContactEmailInline(Member, AdminSite())
        request = RequestFactory().get("/")
        request.user = Member.objects.create_user(
            first_name="A", last_name="B", password="StrongPass123!"
        )
        uuid_dbfield = _ContactEmail._meta.get_field("id")
        formfield = inline.formfield_for_dbfield(uuid_dbfield, request)
        self.assertIsInstance(formfield, NoneSafeUUIDField)

    def test_normalize_replaces_none_string_in_querydict(self):
        """Setlist runs when a 'None' value is normalized to ''."""
        from django.http import QueryDict

        from apps.authn.admin.inlines import NoneSafeUUIDInlineFormSet

        data = QueryDict(mutable=True)
        data["contact_emails-0-id"] = "None"
        normalized = NoneSafeUUIDInlineFormSet._normalize_none_uuid_values(data, "contact_emails")
        self.assertEqual(normalized.get("contact_emails-0-id"), "")


@override_settings(ROOT_URLCONF="config.urls", ADMIN_REQUIRE_CONFIRMATION=False)
class ContactEmailInlinePrimaryFormsetTests(TestCase):
    """Submitting two primary emails through the admin is rejected."""

    def setUp(self):
        from django.core.cache import cache

        cache.clear()
        self.admin = Member.objects.create_superuser(
            password="admin123", first_name="Admin", last_name="User", is_staff=True, is_active=True
        )
        ContactEmail.objects.create(
            member=self.admin,
            email_address="admin@example.com",
            email_type="primary",
            verified=True,
        )
        self.target = Member.objects.create_user(
            first_name="Target", last_name="User", password="target123", is_active=True
        )

    def tearDown(self):
        from django.core.cache import cache

        cache.clear()

    def test_more_than_one_primary_raises_validation_error(self):
        self.client.force_login(self.admin)
        data = {
            "password1": "",
            "password2": "",
            "first_name": "Two",
            "middle_name": "",
            "last_name": "Primaries",
            "is_active": "on",
            "contact_emails-TOTAL_FORMS": "2",
            "contact_emails-INITIAL_FORMS": "0",
            "contact_emails-MIN_NUM_FORMS": "0",
            "contact_emails-MAX_NUM_FORMS": "1000",
            "contact_emails-0-id": "None",
            "contact_emails-0-member": "None",
            "contact_emails-0-email_address": "first@example.com",
            "contact_emails-0-email_type": "primary",
            "contact_emails-0-verified": "on",
            "contact_emails-0-subscribe": "on",
            "contact_emails-1-id": "None",
            "contact_emails-1-member": "None",
            "contact_emails-1-email_address": "second@example.com",
            "contact_emails-1-email_type": "primary",
            "contact_emails-1-verified": "on",
            "contact_emails-1-subscribe": "on",
            "_save": "Save",
        }
        resp = self.client.post("/admin/authn/member/add/", data)
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "A member may only have one primary email.")
        self.assertFalse(Member.objects.filter(first_name="Two", last_name="Primaries").exists())
