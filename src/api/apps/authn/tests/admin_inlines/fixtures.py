"""
Tests for Contact Email inlines on the Member admin
change page: visibility for staff users and correct handling of UUID
primary keys during form submission.
"""

from django.core.cache import cache
from django.test import TestCase

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.support.member_form import member_form_fields


class MemberAdminInlineUUIDSubmitCase(TestCase):
    """Submitting inline forms with UUID PKs must not break on 'None' values.

    Django inline formsets send the literal string "None" for empty UUID
    hidden fields (id, member FK) when adding a new row.  Without the
    NoneSafeUUIDField fix the form returns a validation error:
        "None" is not a valid UUID.
    """

    # noinspection PyPep8Naming
    def setUp(self):
        cache.clear()
        self.admin = Member.objects.create_superuser(
            password="admin123",
            first_name="Admin",
            last_name="User",
            is_staff=True,
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.admin,
            email_address="admin@example.com",
            email_type="primary",
            verified=True,
        )
        self.target = Member.objects.create_user(
            password="target123",
            first_name="Target",
            last_name="User",
            is_active=True,
        )

    # noinspection PyPep8Naming,PyMethodMayBeStatic
    def tearDown(self):
        cache.clear()

    def _change_url(self):
        return f"/admin/authn/member/{self.target.pk}/change/"

    def _build_post_data(self, extra_inline_data=None):
        """Load the admin change page, scrape every <input> value, merge
        inline overrides, and return a dict ready for ``self.client.post``.
        """
        resp = self.client.get(self._change_url())
        self.assertEqual(resp.status_code, 200)
        fields = member_form_fields(resp.content.decode())

        if extra_inline_data:
            fields.update(extra_inline_data)

        fields.pop("_addanother", None)
        fields.pop("_continue", None)
        fields["_save"] = "Save"
        return fields
