from apps.scheduling.models import EventInvitation
from apps.scheduling.services.invitations import mark_invitation_for_member, mark_invitation_opened
from apps.scheduling.tests.invitations_service.fixtures import InvitationServiceCase


class TrackingTests(InvitationServiceCase):
    def test_invitation_open_tracking_is_private_idempotent_and_does_not_downgrade(self):
        invitation = EventInvitation.objects.create(
            event=self.event,
            email=self.participant.email,
            invited_by=self.organizer,
        )
        self.assertFalse(
            mark_invitation_opened(
                event_code="WRONG",
                access_token=invitation.access_token,
            )
        )
        self.assertTrue(
            mark_invitation_opened(
                event_code=self.event.code,
                access_token=invitation.access_token,
            )
        )
        invitation.refresh_from_db()
        opened_at = invitation.opened_at
        self.assertEqual(invitation.status, EventInvitation.Status.OPENED)
        self.assertIsNotNone(opened_at)

        self.assertTrue(
            mark_invitation_opened(
                event_code=self.event.code,
                access_token=invitation.access_token,
            )
        )
        invitation.refresh_from_db()
        self.assertEqual(invitation.opened_at, opened_at)

        mark_invitation_for_member(event=self.event, member=self.participant)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.JOINED)
        mark_invitation_opened(
            event_code=self.event.code,
            access_token=invitation.access_token,
        )
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.JOINED)
