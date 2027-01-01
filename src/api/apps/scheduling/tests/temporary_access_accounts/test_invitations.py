from datetime import timedelta

from django.test import override_settings
from django.utils import timezone

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant, TemporaryEventSession
from apps.scheduling.services.invitations import (
    ManagedParticipantError,
    create_or_reuse_managed_participant,
)
from apps.scheduling.tests.temporary_access_accounts.fixtures import TemporaryAccountCoverageCase


class InvitationsTests(TemporaryAccountCoverageCase):
    @override_settings(INVITATION_MAX_EVENT_RECIPIENTS=1)
    def test_managed_participants_share_the_event_invitation_cap(self):
        first = create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name="First managed",
            email="first-managed@example.com",
        )

        with self.assertRaises(ManagedParticipantError) as caught:
            create_or_reuse_managed_participant(
                event=self.event,
                organizer=self.organizer,
                name="Second managed",
                email="second-managed@example.com",
            )

        self.assertEqual(caught.exception.status_code, 409)
        self.assertIn("at most 1", str(caught.exception))
        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 1)
        self.assertFalse(
            ContactEmail.objects.filter(email_address="second-managed@example.com").exists()
        )
        duplicate = create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name="Ignored duplicate name",
            email="first-managed@example.com",
        )
        self.assertEqual(duplicate["participant"].pk, first["participant"].pk)

    def test_inactive_identity_cannot_be_bound_as_a_managed_participant(self):
        inactive = create_member(
            "inactive-managed@example.com",
            "Inactive",
            "Member",
            is_active=False,
        )

        with self.assertRaises(ManagedParticipantError) as caught:
            create_or_reuse_managed_participant(
                event=self.event,
                organizer=self.organizer,
                name="Inactive managed",
                email="inactive-managed@example.com",
            )

        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(str(caught.exception), "This email belongs to an inactive account.")
        self.assertFalse(Participant.objects.filter(event=self.event, member=inactive).exists())
        self.assertFalse(EventInvitation.objects.filter(event=self.event).exists())

    def test_existing_invitation_is_repaired_for_the_reused_member_and_organizer(self):
        target = create_member("target@example.com", "Target", "Member")
        invitation = EventInvitation.objects.create(
            event=self.event,
            email="target@example.com",
            member=self.outsider,
            invited_by=None,
        )

        result = create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name="Event display name",
            email="target@example.com",
        )

        invitation.refresh_from_db()
        self.assertEqual(result["invitation"].pk, invitation.pk)
        self.assertEqual(invitation.member_id, target.pk)
        self.assertEqual(invitation.invited_by_id, self.organizer.pk)

    def test_temporary_session_string_and_idempotent_revoke_reflect_state(self):
        result = create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name="Session Person",
            email="session@example.com",
        )
        participant = result["participant"]
        session = TemporaryEventSession.objects.create(
            member=participant.member,
            participant=participant,
            invitation=result["invitation"],
            secret_hash="a" * 64,
            expires_at=timezone.now() + timedelta(days=1),
        )

        self.assertIn(f"{self.event.code} [active]", str(session))
        self.assertTrue(session.revoke())
        self.assertFalse(session.revoke())
        self.assertIn(f"{self.event.code} [revoked/expired]", str(session))
