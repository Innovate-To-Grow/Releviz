from unittest.mock import patch

from django.test import override_settings

from apps.authn.tests.admin_login.password_fixtures import LOGIN_URL, AdminPasswordLoginCase


@override_settings(ROOT_URLCONF="config.urls")
class PasswordErrorsTests(AdminPasswordLoginCase):
    def test_post_password_wrong_password_shows_error(self):
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "wrongpass"}
        )
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Invalid email or password", count=1)

    def test_post_password_unknown_email_shows_error(self):
        resp = self.client.post(
            LOGIN_URL,
            {"mode": "password", "email": "unknown@example.com", "password": "testpass123"},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Invalid email or password")

    def test_post_password_non_staff_shows_error(self):
        resp = self.client.post(
            LOGIN_URL,
            {"mode": "password", "email": "regular@example.com", "password": "testpass123"},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Invalid email or password")

    def test_post_password_inactive_user_shows_error(self):
        self.staff.is_active = False
        self.staff.save()
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Invalid email or password")

    def test_password_next_redirect(self):
        url = LOGIN_URL + "?next=/admin/cms/cmspage/"
        resp = self.client.post(
            url, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )
        self.assertRedirects(resp, "/admin/cms/cmspage/", fetch_redirect_response=False)

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    # noinspection PyUnusedLocal
    def test_password_mode_clears_email_code_session(self, mock_issue):
        # Start email-code flow
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertEqual(self.client.session.get("admin_login_step"), "code")

        # Switch to password mode
        resp = self.client.get(LOGIN_URL + "?mode=password")
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="password"')
        self.assertNotIn("admin_login_step", self.client.session)

    def test_toggle_link_on_email_step(self):
        resp = self.client.get(LOGIN_URL)
        self.assertContains(resp, "Sign in with password instead")

    def test_toggle_link_on_password_step(self):
        resp = self.client.get(LOGIN_URL + "?mode=password")
        self.assertContains(resp, "Sign in with email code instead")

    def test_password_rate_limit(self):
        for _ in range(10):
            self.client.post(
                LOGIN_URL,
                {"mode": "password", "email": "admin@example.com", "password": "wrongpass"},
            )

        # 11th attempt should be throttled
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "wrongpass"}
        )
        self.assertEqual(resp.status_code, 429)
        self.assertGreaterEqual(int(resp["Retry-After"]), 1)
        self.assertContains(resp, "Too many login attempts", status_code=429)
