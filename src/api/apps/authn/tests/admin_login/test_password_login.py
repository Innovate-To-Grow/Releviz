from django.test import override_settings

from apps.authn.endpoints.admin.login_helpers import LAST_ADMIN_LOGIN_COOKIE_NAME
from apps.authn.tests.admin_login.password_fixtures import LOGIN_URL, AdminPasswordLoginCase


@override_settings(ROOT_URLCONF="config.urls")
class PasswordLoginTests(AdminPasswordLoginCase):
    def test_get_password_mode_shows_password_form(self):
        resp = self.client.get(LOGIN_URL + "?mode=password")
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="password"')
        self.assertContains(resp, 'name="mode"')
        self.assertContains(resp, "Sign In")

    def test_post_password_valid_credentials_logs_in(self):
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )
        self.assertRedirects(resp, "/admin/", fetch_redirect_response=False)
        # User should be authenticated
        resp2 = self.client.get("/admin/")
        self.assertEqual(resp2.status_code, 200)

    def test_post_password_valid_credentials_sets_last_admin_cookie(self):
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )

        self.assertIn(LAST_ADMIN_LOGIN_COOKIE_NAME, resp.cookies)
        cookie = resp.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME]
        self.assertEqual(cookie["path"], "/admin/")
        self.assertTrue(cookie["httponly"])

    def test_password_login_cookie_can_render_next_login_summary(self):
        self.staff.first_name = "Ada"
        self.staff.last_name = "Lovelace"
        self.staff.save(update_fields=["first_name", "last_name"])
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )
        cookie_value = resp.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME].value
        self.client.logout()
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = cookie_value

        resp = self.client.get(LOGIN_URL + "?mode=password")

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Last signed in")
        self.assertContains(resp, "Ada Lovelace")
        self.assertContains(resp, 'name="password"')
        self.assertContains(resp, "Send verification code instead")
        self.assertNotContains(resp, "admin@example.com")
        self.assertNotContains(resp, 'name="email"')

    def test_remembered_admin_password_login_without_email(self):
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )
        cookie_value = resp.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME].value
        self.client.logout()
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = cookie_value

        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "remembered_admin": "1", "password": "testpass123"}
        )

        self.assertRedirects(resp, "/admin/", fetch_redirect_response=False)

    def test_remembered_admin_wrong_password_keeps_email_hidden(self):
        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "email": "admin@example.com", "password": "testpass123"}
        )
        cookie_value = resp.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME].value
        self.client.logout()
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = cookie_value

        resp = self.client.post(
            LOGIN_URL, {"mode": "password", "remembered_admin": "1", "password": "wrongpass"}
        )

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Invalid password", count=1)
        self.assertNotContains(resp, "admin@example.com")
        self.assertNotContains(resp, 'name="email"')
