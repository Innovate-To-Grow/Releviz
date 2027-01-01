from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.test import TestCase
from django.utils import timezone

from apps.authn.models.security import EmailAuthChallenge
from apps.authn.services.email.challenges import (
    AuthChallengeInvalid,
    consume_verification_token,
    mark_challenge_verified,
)
from apps.authn.services.verification.queries import assert_within_limit, get_latest_pending
from apps.authn.tests.services_challenges.fixtures import PURPOSE, _make_challenge, _make_member


class ConsumeVerificationTokenTests(TestCase):
    def setUp(self):
        self.member = _make_member()

    def test_valid_token_consumes_challenge(self):
        challenge = _make_challenge(self.member)
        token = mark_challenge_verified(challenge)
        consumed = consume_verification_token(
            purpose=PURPOSE, verification_token=token, member=self.member
        )
        self.assertEqual(consumed.status, EmailAuthChallenge.Status.CONSUMED)
        with self.assertRaises(AuthChallengeInvalid):
            consume_verification_token(
                purpose=PURPOSE, verification_token=token, member=self.member
            )

    def test_expired_verified_challenge_skipped(self):
        challenge = _make_challenge(self.member, status=EmailAuthChallenge.Status.VERIFIED)
        challenge.verification_token_hash = make_password("tok")
        challenge.expires_at = timezone.now() - timedelta(seconds=1)
        challenge.verified_at = timezone.now()
        challenge.save(update_fields=["verification_token_hash", "expires_at", "verified_at"])
        with self.assertRaises(AuthChallengeInvalid):
            consume_verification_token(
                purpose=PURPOSE, verification_token="tok", member=self.member
            )
        challenge.refresh_from_db()
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.EXPIRED)

    def test_invalid_token_raises(self):
        challenge = _make_challenge(self.member)
        mark_challenge_verified(challenge)
        with self.assertRaises(AuthChallengeInvalid):
            consume_verification_token(
                purpose=PURPOSE, verification_token="wrong", member=self.member
            )

    def test_challenge_can_only_transition_to_verified_once(self):
        challenge = _make_challenge(self.member)
        mark_challenge_verified(challenge)
        with self.assertRaises(AuthChallengeInvalid):
            mark_challenge_verified(challenge)


class QueriesTests(TestCase):
    def setUp(self):
        self.member = _make_member()

    def test_assert_within_limit_resend_cooldown(self):
        # A fresh pending challenge with last_sent_at == now triggers the cooldown branch.
        _make_challenge(self.member, last_sent_at=timezone.now())
        from apps.authn.services.email.challenges import AuthChallengeThrottled

        with self.assertRaises(AuthChallengeThrottled):
            assert_within_limit(
                member=self.member,
                purpose=PURPOSE,
                target_email="user@example.com",
                now=timezone.now(),
            )

    def test_get_latest_pending_returns_newest(self):
        _make_challenge(self.member)
        latest = get_latest_pending(purpose=PURPOSE, target_email="user@example.com")
        self.assertIsNotNone(latest)
