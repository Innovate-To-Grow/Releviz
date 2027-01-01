from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from apps.authn.models import ContactEmail, EmailAuthChallenge
from apps.authn.tests.support.email_codes import EmailCodeAccountCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class VerifiedAddressesTests(EmailCodeAccountCase):
    def test_password_login_accepts_verified_contact_email(self, _mock_code, _mock_send):
        response = self.client.post(
            "/authn/login/",
            {"email": self.alias.email_address, "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["email"], self.primary_email.email_address)
        self.assertNotIn("username", response.data["user"])
        self.assertIn("access", response.data)
        self.assertEqual(response.data["next_step"], "complete_profile")
        self.assertTrue(response.data["requires_profile_completion"])

    def test_password_login_rejects_unverified_contact_email(self, _mock_code, _mock_send):
        unverified = ContactEmail.objects.create(
            member=self.member,
            email_address="pending@example.com",
            email_type="other",
            verified=False,
        )

        response = self.client.post(
            "/authn/login/",
            {"email": unverified.email_address, "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["non_field_errors"][0], "Invalid credentials.")

    def test_login_code_flow_accepts_verified_contact_email(self, _mock_code, mock_send):
        request_response = self.client.post(
            "/authn/login/request-code/",
            {"email": self.alias.email_address},
            format="json",
        )

        self.assertEqual(request_response.status_code, 202)
        self.assertEqual(EmailAuthChallenge.objects.count(), 1)
        mock_send.assert_called_once()
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "login")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "login")

        verify_response = self.client.post(
            "/authn/login/verify-code/",
            {"email": self.alias.email_address, "code": "654321"},
            format="json",
        )

        self.assertEqual(verify_response.status_code, 200)
        self.assertEqual(verify_response.data["user"]["email"], self.primary_email.email_address)
        self.assertEqual(
            EmailAuthChallenge.objects.first().status, EmailAuthChallenge.Status.CONSUMED
        )
        self.assertEqual(verify_response.data["next_step"], "complete_profile")
        self.assertTrue(verify_response.data["requires_profile_completion"])

    def test_password_login_routes_incomplete_profile_to_complete_profile(
        self, _mock_code, _mock_send
    ):
        self.member.first_name = ""
        self.member.last_name = ""
        self.member.save(update_fields=["first_name", "last_name", "updated_at"])

        response = self.client.post(
            "/authn/login/",
            {"email": self.alias.email_address, "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["next_step"], "complete_profile")
        self.assertTrue(response.data["requires_profile_completion"])

    def test_login_code_flow_routes_incomplete_profile_to_complete_profile(
        self, _mock_code, _mock_send
    ):
        self.member.first_name = ""
        self.member.last_name = ""
        self.member.save(update_fields=["first_name", "last_name", "updated_at"])

        self.client.post(
            "/authn/login/request-code/",
            {"email": self.alias.email_address},
            format="json",
        )

        verify_response = self.client.post(
            "/authn/login/verify-code/",
            {"email": self.alias.email_address, "code": "654321"},
            format="json",
        )

        self.assertEqual(verify_response.status_code, 200)
        self.assertEqual(verify_response.data["next_step"], "complete_profile")
        self.assertTrue(verify_response.data["requires_profile_completion"])

    def test_resend_reports_remaining_wait_and_succeeds_when_cooldown_ends(
        self, _mock_code, mock_send
    ):
        now = timezone.now()
        with patch("django.utils.timezone.now", return_value=now):
            sent = self.client.post(
                "/authn/email-auth/request-code/",
                {"email": self.primary_email.email_address},
                format="json",
            )
        self.assertEqual(sent.status_code, 202)
        self.assertEqual(sent.data["resend_after"], 60)

        with patch("django.utils.timezone.now", return_value=now + timedelta(seconds=20.25)):
            early = self.client.post(
                "/authn/email-auth/request-code/",
                {"email": self.primary_email.email_address},
                format="json",
            )
        self.assertEqual(early.status_code, 429)
        self.assertEqual(early["Retry-After"], "40")
        self.assertEqual(early.data["retry_after"], 40)
        self.assertEqual(mock_send.call_count, 1)

        with patch("django.utils.timezone.now", return_value=now + timedelta(seconds=60)):
            resent = self.client.post(
                "/authn/email-auth/request-code/",
                {"email": self.primary_email.email_address},
                format="json",
            )
        self.assertEqual(resent.status_code, 202)
        self.assertEqual(mock_send.call_count, 2)

    def test_unknown_email_gets_same_resend_metadata(self, _mock_code, mock_send):
        response = self.client.post(
            "/authn/login/request-code/",
            {"email": "unknown@example.com"},
            format="json",
        )
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.data["resend_after"], 60)
        mock_send.assert_not_called()
