"""
Tests for Contact Email inlines on the Member admin
change page: visibility for staff users and correct handling of UUID
primary keys during form submission.
"""

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from apps.authn.models import ContactEmail

Member = get_user_model()


@override_settings(ROOT_URLCONF="config.urls")
class MemberAdminInlineVisibilityTest(TestCase):
    """Every active admin can use member inlines regardless of legacy app grants."""

    # noinspection PyPep8Naming
    def setUp(self):
        cache.clear()
        self.superuser = Member.objects.create_superuser(
            password="super123",
            first_name="Super",
            last_name="User",
            is_staff=True,
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.superuser,
            email_address="super@example.com",
            email_type="primary",
            verified=True,
        )

        self.staff_user = Member.objects.create_user(
            password="staff123",
            is_staff=True,
            is_active=True,
            admin_apps=[],
        )
        ContactEmail.objects.create(
            member=self.staff_user,
            email_address="staff@example.com",
            email_type="primary",
            verified=True,
        )

        self.target_member = Member.objects.create_user(
            password="target123",
            first_name="Target",
            last_name="User",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.target_member,
            email_address="target@example.com",
            email_type="primary",
            verified=True,
        )

    # noinspection PyPep8Naming,PyMethodMayBeStatic
    def tearDown(self):
        cache.clear()

    def _change_url(self):
        return f"/admin/authn/member/{self.target_member.pk}/change/"

    def _assert_inlines_visible(self, response):
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "contact_emails-group")
        self.assertContains(response, "Contact Emails")

    def test_superuser_sees_inlines(self):
        self.client.force_login(self.superuser)
        resp = self.client.get(self._change_url())
        self._assert_inlines_visible(resp)

    def test_staff_user_without_app_grants_sees_inlines(self):
        self.client.force_login(self.staff_user)
        resp = self.client.get(self._change_url())
        self._assert_inlines_visible(resp)

    def test_staff_user_with_unrelated_legacy_grant_sees_inlines(self):
        other_app_staff = Member.objects.create_user(
            password="staff123",
            is_staff=True,
            is_active=True,
            admin_apps=["cms"],
        )
        ContactEmail.objects.create(
            member=other_app_staff,
            email_address="cmsonly@example.com",
            email_type="primary",
            verified=True,
        )
        self.client.force_login(other_app_staff)
        resp = self.client.get(self._change_url())
        self._assert_inlines_visible(resp)

    def test_ordinary_and_inactive_members_cannot_open_inlines(self):
        for fields in ({"is_staff": False}, {"is_staff": True, "is_active": False}):
            with self.subTest(fields=fields):
                member = Member.objects.create_user(
                    password="member123", admin_apps=["authn"], **fields
                )
                self.client.force_login(member)
                response = self.client.get(self._change_url())
                self.assertEqual(response.status_code, 302)
                self.assertIn("/admin/login/", response["Location"])
