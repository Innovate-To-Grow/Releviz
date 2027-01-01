from unittest.mock import patch

from django.conf import settings

from apps.authn.tests.support.email_codes import EmailCodeAccountCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class RedirectsTests(EmailCodeAccountCase):
    def test_unified_email_auth_uses_login_flow_for_active_primary_email(
        self, _mock_code, mock_send
    ):
        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": self.primary_email.email_address},
            format="json",
        )

        self.assertEqual(request_response.status_code, 202)
        self.assertNotIn("flow", request_response.data)
        self.assertNotIn("next_step", request_response.data)
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "auth")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "login")

        verify_response = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": self.primary_email.email_address, "code": "654321"},
            format="json",
        )

        self.assertEqual(verify_response.status_code, 200)
        self.assertEqual(verify_response.data["next_step"], "complete_profile")
        self.assertTrue(verify_response.data["requires_profile_completion"])
        self.assertIn("access", verify_response.data)
        self.assertNotIn("refresh", verify_response.data)
        refresh_cookie = verify_response.cookies[settings.AUTH_REFRESH_COOKIE_NAME]
        self.assertTrue(refresh_cookie["httponly"])

    def test_unified_email_auth_forwards_safe_next_path(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {
                "email": self.primary_email.email_address,
                "next": "/settings?complete_profile=1",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(mock_send.call_args.kwargs["link_next"], "/settings?complete_profile=1")

    def test_unified_email_auth_rejects_external_next_url(self, _mock_code, _mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {
                "email": self.primary_email.email_address,
                "next": "https://attacker.example/steal",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_unified_email_auth_uses_requested_source_for_email_link(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": self.primary_email.email_address, "source": "subscribe"},
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "auth")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "subscribe")

    def test_unified_email_auth_forwards_event_slug_to_email_link(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {
                "email": self.primary_email.email_address,
                "source": "event_registration",
                "event": "demo-day",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(mock_send.call_args.kwargs["link_event"], "demo-day")

    def test_unified_email_auth_defaults_event_to_empty(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": self.primary_email.email_address, "source": "event_registration"},
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(mock_send.call_args.kwargs["link_event"], "")

    def test_unified_email_auth_rejects_invalid_event_slug(self, _mock_code, _mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {
                "email": self.primary_email.email_address,
                "source": "event_registration",
                "event": "bad slug!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_unified_email_auth_forwards_event_slug_on_register_branch(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "brand-new@example.com", "source": "event_registration", "event": "demo-day"},
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(mock_send.call_args.kwargs["link_event"], "demo-day")
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "auth")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "event_registration")
