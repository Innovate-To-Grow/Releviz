from __future__ import annotations

from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.contrib.auth.hashers import make_password
from django.test import TestCase
from django.utils import timezone

from apps.authn.models import EmailAuthChallenge
from apps.authn.tests.services_validation.fixtures import _challenge
from apps.authn.tests.support.members import member_with_optional_contact


class ChallengeBranchTests(TestCase):
    def setUp(self):
        self.member = member_with_optional_contact()

    def test_compatibility_verify_wrapper_delegates(self):
        from apps.authn.services.email import challenges

        with patch.object(challenges, "verify_email_code", return_value="verified") as verify:
            self.assertEqual(
                challenges.verify_email_challenge(
                    email="user@example.com",
                    code="123456",
                    purpose=EmailAuthChallenge.Purpose.LOGIN,
                    consume=False,
                    scope_key="legacy",
                ),
                "verified",
            )
        verify.assert_called_once()

    def test_restore_keeps_old_codes_expired_when_new_replacement_exists(self):
        from apps.authn.services.verification.issue import (
            _restore_superseded_challenges,
        )

        previous = _challenge(
            self.member,
            status=EmailAuthChallenge.Status.EXPIRED,
            target_email="user@example.com",
        )
        failed = _challenge(self.member, target_email="user@example.com")
        replacement = _challenge(self.member, target_email="user@example.com")
        _restore_superseded_challenges(
            challenge=failed,
            superseded_states=[(previous.pk, EmailAuthChallenge.Status.PENDING)],
        )
        previous.refresh_from_db()
        self.assertEqual(previous.status, EmailAuthChallenge.Status.EXPIRED)
        self.assertTrue(EmailAuthChallenge.objects.filter(pk=replacement.pk).exists())

    def test_pending_query_without_row_lock(self):
        from apps.authn.services.verification.queries import (
            get_latest_pending_for_purposes,
        )

        challenge = _challenge(self.member)
        self.assertEqual(
            get_latest_pending_for_purposes(
                purposes=[challenge.purpose],
                target_email=challenge.target_email,
                for_update=False,
            ),
            challenge,
        )

    def test_unsupported_transition_and_lost_transition_are_rejected(self):
        from apps.authn.services.verification.verify import (
            _verify_and_transition_email_code,
        )

        challenge = _challenge(self.member)
        with self.assertRaisesMessage(ValueError, "Unsupported"):
            _verify_and_transition_email_code(
                purposes=[challenge.purpose],
                target_email=challenge.target_email,
                code="123456",
                target_status="unsupported",
            )

        challenge.delete()
        challenge = _challenge(self.member)
        update_queryset = MagicMock()
        update_queryset.update.return_value = 0
        with (
            patch(
                "apps.authn.services.verification.verify.latest_pending_for_input",
                return_value=challenge,
            ),
            patch.object(EmailAuthChallenge.objects, "filter", return_value=update_queryset),
        ):
            result = _verify_and_transition_email_code(
                purposes=[challenge.purpose],
                target_email=challenge.target_email,
                code="123456",
                target_status=EmailAuthChallenge.Status.CONSUMED,
            )
        self.assertIsNone(result[0])

    def test_mark_verified_lost_update_is_rejected(self):
        from apps.authn.services.email.challenges import AuthChallengeInvalid
        from apps.authn.services.verification.consumption import mark_challenge_verified

        challenge = _challenge(self.member)
        locked_queryset = MagicMock()
        locked_queryset.filter.return_value.first.return_value = challenge
        update_queryset = MagicMock()
        update_queryset.update.return_value = 0
        with (
            patch.object(
                EmailAuthChallenge.objects,
                "select_for_update",
                return_value=locked_queryset,
            ),
            patch.object(EmailAuthChallenge.objects, "filter", return_value=update_queryset),
        ):
            with self.assertRaises(AuthChallengeInvalid):
                mark_challenge_verified(challenge)

    def test_consume_login_challenge_rejects_non_pending_row(self):
        from apps.authn.services.email.challenges import (
            AuthChallengeInvalid,
            consume_login_or_registration_challenge,
        )

        challenge = _challenge(self.member, status=EmailAuthChallenge.Status.CONSUMED)
        with self.assertRaises(AuthChallengeInvalid):
            consume_login_or_registration_challenge(challenge)

        pending = _challenge(
            self.member,
            target_email="second@example.com",
            status=EmailAuthChallenge.Status.PENDING,
        )
        consume_login_or_registration_challenge(pending)
        self.assertEqual(pending.status, EmailAuthChallenge.Status.CONSUMED)

    def test_consume_token_without_member_handles_empty_hash_and_lost_update(self):
        from apps.authn.services.verification.consumption import _consume_verification_token

        _challenge(
            self.member,
            status=EmailAuthChallenge.Status.VERIFIED,
            verification_token_hash="",
            verified_at=timezone.now() - timedelta(seconds=1),
        )
        matching = _challenge(
            self.member,
            status=EmailAuthChallenge.Status.VERIFIED,
            verification_token_hash=make_password("token"),
            verified_at=timezone.now(),
        )
        update_queryset = MagicMock()
        update_queryset.update.return_value = 0
        with patch.object(EmailAuthChallenge.objects, "filter", return_value=update_queryset):
            result = _consume_verification_token(
                purpose=matching.purpose,
                verification_token="token",
                member=None,
            )
        self.assertIsNone(result)
