from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.authn.models import Member
from apps.authn.models.security import EmailAuthChallenge
from apps.authn.services.email.challenges import (
    AuthChallengeInvalid,
    verify_email_code,
    verify_email_code_and_mint_token,
)
from apps.authn.tests.services_challenges.fixtures import PURPOSE, _make_challenge, _make_member


class VerifyEmailCodeTests(TestCase):
    def setUp(self):
        self.member = _make_member()

    def test_no_challenge_raises(self):
        with self.assertRaises(AuthChallengeInvalid):
            verify_email_code(purpose=PURPOSE, target_email="user@example.com", code="123456")

    def test_expired_challenge_marked_and_raises(self):
        challenge = _make_challenge(self.member, expires_at=timezone.now() - timedelta(minutes=1))
        with self.assertRaisesMessage(AuthChallengeInvalid, "invalid or has expired"):
            verify_email_code(purpose=PURPOSE, target_email="user@example.com", code="123456")
        challenge.refresh_from_db()
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.EXPIRED)

    def test_wrong_code_raises_invalid(self):
        challenge = _make_challenge(self.member)
        with self.assertRaisesMessage(AuthChallengeInvalid, "invalid or has expired"):
            verify_email_code(purpose=PURPOSE, target_email="user@example.com", code="000000")
        challenge.refresh_from_db()
        self.assertEqual(challenge.attempts, 1)

    def test_wrong_code_on_last_attempt_raises(self):
        challenge = _make_challenge(self.member, attempts=4)
        with self.assertRaisesMessage(AuthChallengeInvalid, "invalid or has expired"):
            verify_email_code(purpose=PURPOSE, target_email="user@example.com", code="000000")
        challenge.refresh_from_db()
        self.assertEqual(challenge.attempts, 5)
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.EXPIRED)

    def test_correct_code_consumes_challenge(self):
        _make_challenge(self.member)
        result = verify_email_code(purpose=PURPOSE, target_email="user@example.com", code="123456")
        self.assertEqual(result.status, EmailAuthChallenge.Status.CONSUMED)
        with self.assertRaises(AuthChallengeInvalid):
            verify_email_code(purpose=PURPOSE, target_email="user@example.com", code="123456")

    def test_correct_code_returns_approved_callback_result(self):
        challenge = _make_challenge(self.member)

        result = verify_email_code(
            purpose=PURPOSE,
            target_email="user@example.com",
            code="123456",
            approved_callback=lambda approved: f"approved:{approved.pk}",
        )

        self.assertEqual(result, f"approved:{challenge.pk}")
        challenge.refresh_from_db()
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.CONSUMED)

    def test_approved_callback_failure_rolls_back_code_and_member_write(self):
        challenge = _make_challenge(self.member)
        original_first_name = self.member.first_name

        def fail_after_member_write(_approved):
            Member.objects.filter(pk=self.member.pk).update(first_name="Not committed")
            raise RuntimeError("JWT creation failed")

        with self.assertRaisesMessage(RuntimeError, "JWT creation failed"):
            verify_email_code(
                purpose=PURPOSE,
                target_email="user@example.com",
                code="123456",
                approved_callback=fail_after_member_write,
            )

        challenge.refresh_from_db()
        self.member.refresh_from_db()
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.PENDING)
        self.assertEqual(self.member.first_name, original_first_name)

    def test_correct_code_and_token_creation_are_one_transition(self):
        challenge = _make_challenge(self.member)
        verified, token = verify_email_code_and_mint_token(
            purpose=PURPOSE,
            target_email="user@example.com",
            code="123456",
            member=self.member,
        )
        self.assertEqual(verified.status, EmailAuthChallenge.Status.VERIFIED)
        self.assertTrue(token)
        challenge.refresh_from_db()
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.VERIFIED)
        with self.assertRaises(AuthChallengeInvalid):
            verify_email_code_and_mint_token(
                purpose=PURPOSE,
                target_email="user@example.com",
                code="123456",
                member=self.member,
            )
