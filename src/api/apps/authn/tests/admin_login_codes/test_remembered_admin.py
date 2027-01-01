from unittest.mock import patch

from django.templatetags import i18n
from django.test import override_settings

from apps.authn.endpoints.admin.login_helpers import LAST_ADMIN_LOGIN_COOKIE_NAME
from apps.authn.tests.admin_login_codes.fixtures import (
    LOGIN_URL,
    PURPOSE,
    _last_admin_cookie_value,
)
from apps.authn.tests.support.admin_login import AdminLoginViewCase


@override_settings(ROOT_URLCONF="config.urls")
class RememberedAdminTests(AdminLoginViewCase):
    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    # noinspection PyUnusedLocal
    def test_code_step_hides_last_admin_summary(self, mock_issue):
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _last_admin_cookie_value(self.staff)

        resp = self.client.post(LOGIN_URL, {"email": "admin@example.com"})

        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="code"')
        self.assertNotContains(resp, "Last signed in")

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_remembered_admin_can_request_code_without_email_display(self, mock_issue):
        self.staff.first_name = "Ada"
        self.staff.last_name = "Lovelace"
        self.staff.save(update_fields=["first_name", "last_name"])
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _last_admin_cookie_value(self.staff)

        resp = self.client.post(LOGIN_URL, {"action": "remembered_code"})

        self.assertEqual(resp.status_code, 200)
        mock_issue.assert_called_once()
        call_kwargs = mock_issue.call_args.kwargs
        self.assertEqual(call_kwargs["member"], self.staff)
        self.assertEqual(call_kwargs["purpose"], PURPOSE)
        self.assertEqual(call_kwargs["target_email"], "admin@example.com")
        self.assertContains(resp, 'name="code"')
        self.assertContains(resp, "A verification code has been sent to Ada Lovelace.")
        self.assertContains(resp, "We sent a 6-digit code to Ada Lovelace.")
        self.assertNotContains(resp, "admin@example.com")
        self.assertEqual(self.client.session.get("admin_login_step"), "code")
        self.assertTrue(self.client.session.get("admin_login_hide_email"))

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_hidden_recipient_translation_is_escaped(self, mock_issue):
        self.staff.first_name = "Ada"
        self.staff.last_name = "Lovelace"
        self.staff.save(update_fields=["first_name", "last_name"])
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _last_admin_cookie_value(self.staff)
        original_gettext = i18n.translation.gettext

        def malicious_gettext(message):
            if message.startswith("We sent a 6-digit code"):
                return "<script>alert('translated')</script> %(name)s"
            return original_gettext(message)

        with patch(
            "django.templatetags.i18n.translation.gettext",
            side_effect=malicious_gettext,
        ):
            response = self.client.post(LOGIN_URL, {"action": "remembered_code"})

        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, "<script>alert('translated')</script>")
        self.assertContains(
            response,
            "&lt;script&gt;alert(&#x27;translated&#x27;)&lt;/script&gt; Ada Lovelace",
        )
