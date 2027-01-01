from unittest.mock import patch

from django.test import override_settings

from apps.authn.services.email.challenges import AuthChallengeDeliveryError, AuthChallengeThrottled
from apps.authn.tests.admin_login.cookie_fixtures import LOGIN_URL, RememberedAdminCase


@override_settings(ROOT_URLCONF="config.urls")
class AdminRememberedCodeTest(RememberedAdminCase):
    @patch("apps.authn.endpoints.admin_login.email_code.logging")
    def test_remembered_code_success_sends_code(self, _mock_log):
        self._set_remembered_cookie()
        with patch(
            "apps.authn.endpoints.admin_login.email_code.issue_email_challenge"
        ) as mock_issue:
            resp = self.client.post(LOGIN_URL, {"action": "remembered_code"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "verification code has been sent")
        mock_issue.assert_called_once()

    def test_remembered_code_no_member_shows_email_step(self):
        # No cookie -> member is None
        resp = self.client.post(LOGIN_URL, {"action": "remembered_code"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Unable to send verification code.")

    def test_remembered_code_throttled(self):
        self._set_remembered_cookie()
        with patch(
            "apps.authn.endpoints.admin_login.email_code.issue_email_challenge",
            side_effect=AuthChallengeThrottled("Slow down"),
        ):
            resp = self.client.post(LOGIN_URL, {"action": "remembered_code"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Slow down")

    def test_remembered_code_delivery_error(self):
        self._set_remembered_cookie()
        with patch(
            "apps.authn.endpoints.admin_login.email_code.issue_email_challenge",
            side_effect=AuthChallengeDeliveryError("nope"),
        ):
            resp = self.client.post(LOGIN_URL, {"action": "remembered_code"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Failed to send verification code")


@override_settings(ROOT_URLCONF="config.urls")
class AdminCodeStepNoStateTest(RememberedAdminCase):
    def test_get_code_step_renders_when_session_in_code(self):
        # Drive the session into the "code" step, then GET.
        session = self.client.session
        session["admin_login_step"] = "code"
        session["admin_login_email"] = "admin@example.com"
        session["admin_login_member_id"] = str(self.staff.pk)
        session.save()
        resp = self.client.get(LOGIN_URL)
        self.assertEqual(resp.status_code, 200)
