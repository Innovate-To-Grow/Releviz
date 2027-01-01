from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.hashers import make_password

from apps.authn.models import EmailAuthChallenge
from apps.authn.tests.api_code_errors.identities import PURPOSE_LOGIN, PublicEmailCodeViewEdgeCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class VerificationTests(PublicEmailCodeViewEdgeCase):
    # ── invalid serializer payloads (return 400) ──────────
    def test_login_verify_invalid_payload(self, _c, _s):
        resp = self.client.post("/authn/login/verify-code/", {}, format="json")
        self.assertEqual(resp.status_code, 400)

    def test_email_auth_verify_invalid_payload(self, _c, _s):
        resp = self.client.post(
            "/authn/email-auth/verify-code/", {"email": "x@y.com", "code": "12"}, format="json"
        )
        self.assertEqual(resp.status_code, 400)

    def test_register_verify_invalid_payload(self, _c, _s):
        resp = self.client.post("/authn/register/verify-code/", {}, format="json")
        self.assertEqual(resp.status_code, 400)

    # ── inactive member on login verify ─────
    def test_login_verify_inactive_member_rejected(self, _c, _s):
        from django.utils import timezone

        EmailAuthChallenge.objects.create(
            member=self.inactive,
            purpose=PURPOSE_LOGIN,
            target_email="inactive@example.com",
            code_hash=make_password("654321"),
            expires_at=timezone.now() + timedelta(minutes=10),
            max_attempts=5,
            last_sent_at=timezone.now(),
        )
        resp = self.client.post(
            "/authn/login/verify-code/",
            {"email": "inactive@example.com", "code": "654321"},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(
            EmailAuthChallenge.objects.get(member=self.inactive, purpose=PURPOSE_LOGIN).status,
            EmailAuthChallenge.Status.PENDING,
        )

    # ── unified verify login-with-inactive ──
    def test_email_auth_verify_inactive_login_rejected(self, _c, _s):
        from django.utils import timezone

        # A LOGIN-purpose challenge for an inactive member -> flow="login" + inactive -> 400.
        EmailAuthChallenge.objects.create(
            member=self.inactive,
            purpose=PURPOSE_LOGIN,
            target_email="inactive@example.com",
            code_hash=make_password("654321"),
            expires_at=timezone.now() + timedelta(minutes=10),
            max_attempts=5,
            last_sent_at=timezone.now(),
        )
        resp = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": "inactive@example.com", "code": "654321"},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(
            EmailAuthChallenge.objects.get(member=self.inactive, purpose=PURPOSE_LOGIN).status,
            EmailAuthChallenge.Status.PENDING,
        )
