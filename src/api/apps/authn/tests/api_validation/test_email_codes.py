from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase, TestCase

from apps.authn.models import Member
from apps.authn.tests.support.members import member_with_optional_contact


class EmailCodeHelperResponseTests(SimpleTestCase):
    def test_request_code_invalid_serializer_returns_400(self):
        """Invalid serializer -> 400 with errors."""
        from apps.authn.endpoints.auth import email_code_helpers

        request = SimpleNamespace(data={})

        class _Serializer:
            def __init__(self, data=None):
                self.errors = {"email": ["required"]}

            def is_valid(self):
                return False

        response = email_code_helpers.request_code_response(request, _Serializer)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data, {"email": ["required"]})

    def test_auth_challenge_invalid_returns_400(self):
        """AuthChallengeInvalid on save -> 400 generic detail."""
        from apps.authn.constants import VERIFICATION_INVALID
        from apps.authn.endpoints.auth import email_code_helpers
        from apps.authn.services.email.challenges import AuthChallengeInvalid

        request = SimpleNamespace(data={})

        class _Serializer:
            def __init__(self, data=None):
                pass

            def is_valid(self):
                return True

            def save(self):
                raise AuthChallengeInvalid("bad")

        response = email_code_helpers.auth_challenge_response(request, _Serializer)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data, {"detail": VERIFICATION_INVALID})


class EmailCodeCompletionBranchTests(TestCase):
    def test_link_subscriber_without_primary_and_full_active_registration(self):
        from apps.authn.endpoints.auth import completion
        from apps.authn.models import EmailAuthChallenge

        member = member_with_optional_contact(is_active=True, access_level=Member.AccessLevel.FULL)
        completion._link_email_subscriber(member)
        challenge = SimpleNamespace(
            member_id=member.pk,
            target_email="missing@example.com",
            purpose=EmailAuthChallenge.Purpose.REGISTER,
        )
        payload = completion._complete_registration(challenge)
        self.assertEqual(payload["message"], "Email verified. Registration successful.")

    def test_temporary_registration_with_empty_display_name_skips_participant_update(self):
        from apps.authn.endpoints.auth import completion
        from apps.authn.models import EmailAuthChallenge
        from apps.scheduling.models import Participant

        member = member_with_optional_contact(
            first_name="",
            last_name="",
            is_active=True,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        challenge = SimpleNamespace(
            member_id=member.pk,
            target_email="missing@example.com",
            purpose=EmailAuthChallenge.Purpose.REGISTER,
        )
        with patch.object(Participant.objects, "filter", wraps=Participant.objects.filter) as query:
            payload = completion._complete_registration(challenge)
        self.assertEqual(payload["message"], "Email verified. Registration successful.")
        # Only the ownership claim runs; the empty display name skips the rename.
        query.assert_called_once_with(member=member, response_claimed_at__isnull=True)

    def test_details_are_applied_only_to_a_temporary_member(self):
        from apps.authn.endpoints.auth import completion
        from apps.authn.models import EmailAuthChallenge

        details = {"password": "StrongPass123!", "first_name": "Real", "last_name": "Person"}
        temporary = member_with_optional_contact(
            first_name="Temp",
            is_active=True,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        full = member_with_optional_contact(
            first_name="Full", is_active=True, access_level=Member.AccessLevel.FULL
        )
        for member in (temporary, full):
            challenge = SimpleNamespace(
                member_id=member.pk,
                target_email="person@example.com",
                purpose=EmailAuthChallenge.Purpose.REGISTER,
            )
            completion._complete_registration(challenge, details=details)
            member.refresh_from_db()

        self.assertEqual((temporary.first_name, temporary.last_name), ("Real", "Person"))
        self.assertEqual(temporary.email, "person@example.com")
        self.assertTrue(temporary.check_password("StrongPass123!"))
        self.assertEqual(full.first_name, "Full")
