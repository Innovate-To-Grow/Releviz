from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import TestCase
from django.utils import timezone

from apps.authn.tests.support.members import member_with_optional_contact


class SecurityPruningBranchTests(TestCase):
    def test_prune_security_state_updates_and_deletes_all_retained_state(self):
        from apps.authn.models import AuthRateLimitBucket
        from apps.authn.security.retention import prune_auth_security_state

        member = member_with_optional_contact()
        stale_bucket = AuthRateLimitBucket.objects.create(
            scope="stale:ip",
            key_hash="a" * 64,
        )
        challenge = __import__(
            "apps.authn.models", fromlist=["EmailAuthChallenge"]
        ).EmailAuthChallenge.objects.create(
            member=member,
            purpose="login",
            target_email="expired@example.com",
            code_hash="hash",
            expires_at=timezone.now() - timezone.timedelta(minutes=1),
            status="pending",
        )
        jobs = MagicMock()
        jobs.update.return_value = 2
        temp_sessions = MagicMock()
        temp_sessions.delete.return_value = (3, {})
        temp_model = SimpleNamespace(objects=MagicMock())
        temp_model.objects.filter.return_value = temp_sessions
        tokens = MagicMock()
        tokens.delete.return_value = (4, {})

        now = timezone.now()
        AuthRateLimitBucket.objects.filter(pk=stale_bucket.pk).update(
            updated_at=now - timezone.timedelta(days=8)
        )
        with (
            patch("django.apps.apps.get_model", return_value=temp_model),
            patch("apps.mail.models.EmailDeliveryJob.objects.filter", return_value=jobs),
            patch(
                "rest_framework_simplejwt.token_blacklist.models.OutstandingToken.objects.filter",
                return_value=tokens,
            ),
        ):
            result = prune_auth_security_state(now=now)

        challenge.refresh_from_db()
        self.assertEqual(challenge.status, "expired")
        self.assertEqual(result["authChallenges"], 1)
        self.assertEqual(result["authEmailJobs"], 2)
        self.assertEqual(result["rateLimitBuckets"], 1)
        self.assertEqual(result["temporaryEventSessions"], 3)
        self.assertEqual(result["outstandingTokens"], 4)
