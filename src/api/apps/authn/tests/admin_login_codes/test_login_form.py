from django.test import override_settings

from apps.authn.endpoints.admin.login_helpers import LAST_ADMIN_LOGIN_COOKIE_NAME
from apps.authn.models import Member
from apps.authn.tests.admin_login_codes.fixtures import (
    LOGIN_URL,
    _last_admin_cookie_value,
)
from apps.authn.tests.support.admin_login import AdminLoginViewCase


@override_settings(ROOT_URLCONF="config.urls")
class LoginFormTests(AdminLoginViewCase):
    # ── GET requests ────────────────────────────────────────────────
    def test_get_shows_email_form(self):
        resp = self.client.get(LOGIN_URL)
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')
        self.assertContains(resp, "Send verification code")

    def test_get_without_last_admin_cookie_hides_last_signed_in_summary(self):
        resp = self.client.get(LOGIN_URL)
        self.assertEqual(resp.status_code, 200)
        self.assertNotContains(resp, "Last signed in")

    def test_get_with_last_admin_cookie_shows_member_summary(self):
        self.staff.first_name = "Ada"
        self.staff.last_name = "Lovelace"
        self.staff.save(update_fields=["first_name", "last_name"])
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _last_admin_cookie_value(self.staff)

        resp = self.client.get(LOGIN_URL)

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Last signed in")
        self.assertContains(resp, "Ada Lovelace")
        self.assertContains(resp, 'name="password"')
        self.assertContains(resp, "Send verification code instead")
        self.assertNotContains(resp, "admin@example.com")
        self.assertNotContains(resp, 'name="email"')

    def test_get_with_tampered_last_admin_cookie_ignores_summary(self):
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = "tampered-cookie"

        resp = self.client.get(LOGIN_URL)

        self.assertEqual(resp.status_code, 200)
        self.assertNotContains(resp, "Last signed in")

    def test_get_different_account_with_last_admin_cookie_shows_email_form(self):
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _last_admin_cookie_value(self.staff)

        resp = self.client.get(LOGIN_URL + "?step=email&different=1")

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')
        self.assertNotContains(resp, "Last signed in")
        self.assertNotContains(resp, "admin@example.com")

    def test_get_with_ineligible_last_admin_cookie_ignores_summary(self):
        inactive_staff = Member.objects.create_user(
            password="testpass123",
            first_name="Inactive",
            last_name="Admin",
            is_staff=True,
            is_active=False,
        )
        for member in (inactive_staff, self.non_staff):
            with self.subTest(member=member.pk):
                self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _last_admin_cookie_value(member)

                resp = self.client.get(LOGIN_URL)

                self.assertEqual(resp.status_code, 200)
                self.assertNotContains(resp, "Last signed in")

    def test_authenticated_staff_redirects(self):
        self.client.force_login(self.staff)
        resp = self.client.get(LOGIN_URL)
        self.assertRedirects(resp, "/admin/", fetch_redirect_response=False)

    def test_authenticated_staff_post_redirects(self):
        """POST while already authenticated should redirect, not process the form."""
        self.client.force_login(self.staff)
        resp = self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertRedirects(resp, "/admin/", fetch_redirect_response=False)

    def test_get_code_step_without_session_shows_email_form(self):
        """Directly visiting the code step without session state falls back to email form."""
        resp = self.client.get(LOGIN_URL)
        self.assertContains(resp, 'name="email"')
        self.assertNotContains(resp, 'name="code"')
