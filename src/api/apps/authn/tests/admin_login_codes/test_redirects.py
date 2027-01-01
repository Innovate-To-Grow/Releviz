from unittest.mock import patch

from django.test import override_settings

from apps.authn.tests.admin_login_codes.fixtures import (
    LOGIN_URL,
    _create_pending_challenge,
)
from apps.authn.tests.support.admin_login import AdminLoginViewCase


@override_settings(ROOT_URLCONF="config.urls")
class RedirectsTests(AdminLoginViewCase):
    # ── navigation and redirects ────────────────────────────────────
    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    # noinspection PyUnusedLocal
    def test_step_email_query_resets_flow(self, mock_issue):
        # Step 1 → code step
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertEqual(self.client.session.get("admin_login_step"), "code")

        # Reset via ?step=email
        resp = self.client.get(LOGIN_URL + "?step=email")
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')
        self.assertNotIn("admin_login_step", self.client.session)

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    # noinspection PyUnusedLocal
    def test_next_redirect_parameter(self, mock_issue):
        # Step 1
        url = LOGIN_URL + "?next=/admin/cms/cmspage/"
        self.client.post(url, {"email": "admin@example.com"})

        challenge = _create_pending_challenge(self.staff, "admin@example.com")

        with patch(
            "apps.authn.endpoints.admin_login.email_code.verify_email_code", return_value=challenge
        ):
            resp = self.client.post(url, {"code": "123456"})

        self.assertRedirects(resp, "/admin/cms/cmspage/", fetch_redirect_response=False)

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    # noinspection PyUnusedLocal
    def test_next_rejects_external_urls(self, mock_issue):
        url = LOGIN_URL + "?next=https://evil.com"
        self.client.post(url, {"email": "admin@example.com"})

        challenge = _create_pending_challenge(self.staff, "admin@example.com")

        with patch(
            "apps.authn.endpoints.admin_login.email_code.verify_email_code", return_value=challenge
        ):
            resp = self.client.post(url, {"code": "123456"})

        # Should redirect to /admin/ instead of external URL
        self.assertRedirects(resp, "/admin/", fetch_redirect_response=False)
