import uuid
from types import SimpleNamespace

from django.conf import settings
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation
from apps.scheduling.services.temporary_access import (
    temporary_access_rate_identity,
    temporary_session_from_request,
    temporary_session_member_has_full_access,
)
from apps.scheduling.services.temporary_access.opening import _invitation_and_participant
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class TemporaryAccessServiceEdgeTests(TemporaryAccessEdgeFixture):
    def test_rate_limit_identity_canonicalizes_equivalent_event_link_tokens(self):
        token = self.invitation.access_token
        canonical = temporary_access_rate_identity(self.event.code, token)
        self.assertEqual(
            canonical,
            temporary_access_rate_identity(self.event.code.lower(), f"{{{token}}}"),
        )
        self.assertEqual(
            canonical,
            temporary_access_rate_identity(f" {self.event.code} ", token.hex.upper()),
        )
        self.assertEqual(
            temporary_access_rate_identity(self.event.code, " NOT-A-UUID "),
            temporary_access_rate_identity(self.event.code.lower(), "not-a-uuid"),
        )

    def test_invitation_lookup_rejects_malformed_tokens_and_missing_participants(self):
        self.assertEqual(
            _invitation_and_participant(event_code=self.event.code, access_token=[]), (None, None)
        )

        second_temp = create_member(
            "no-participant@example.com",
            access_level="temporary",
            contact_verified=False,
        )
        orphan_invitation = EventInvitation.objects.create(
            event=self.event,
            member=second_temp,
            email="no-participant@example.com",
            first_sent_at=timezone.now(),
        )
        self.assertEqual(
            _invitation_and_participant(
                event_code=self.event.code,
                access_token=orphan_invitation.access_token,
            ),
            (None, None),
        )

    def test_session_parser_rejects_bad_or_unknown_ids_and_revokes_upgraded_accounts(self):
        cookie_name = settings.TEMP_EVENT_COOKIE_NAME
        malformed = SimpleNamespace(COOKIES={cookie_name: "not-a-uuid.secret"})
        self.assertIsNone(temporary_session_from_request(malformed))
        self.assertFalse(temporary_session_member_has_full_access(malformed))

        unknown = SimpleNamespace(COOKIES={cookie_name: f"{uuid.uuid4()}.secret"})
        self.assertIsNone(temporary_session_from_request(unknown))
        self.assertFalse(temporary_session_member_has_full_access(unknown))

        self.temporary.access_level = "full"
        self.temporary.save(update_fields=["access_level"])
        upgraded = SimpleNamespace(COOKIES={cookie_name: self.session_cookie()})
        self.assertIsNone(temporary_session_from_request(upgraded))
        self.session.refresh_from_db()
        self.assertIsNotNone(self.session.revoked_at)
