from unittest.mock import patch

from django.db import IntegrityError

from apps.authn.models import ContactEmail, Member
from apps.authn.models.members.admin_invitation import AdminInvitation
from apps.authn.tests.invitation.fixtures import AcceptInvitationViewCase


class ConcurrentClaimTests(AcceptInvitationViewCase):
    def test_post_insert_race_upgrades_verified_winner_without_transferring_contact(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        winner = Member.objects.create_user(
            password="StrongPass123!",
            is_active=False,
            is_staff=False,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        winning_contact = ContactEmail.objects.create(
            member=winner,
            email_address="invite@example.com",
            email_type="secondary",
            verified=True,
        )
        invitation = self._create_invitation(email="Invite@Example.com")

        with (
            patch.object(
                AcceptInvitationView,
                "_get_verified_member",
                side_effect=[None, None],
            ),
            patch.object(
                AcceptInvitationView,
                "_get_contact_for_update",
                side_effect=[None, winning_contact],
            ),
            patch(
                "apps.authn.endpoints.admin.membership.ContactEmail.objects.create",
                side_effect=IntegrityError("concurrent unique insert"),
            ),
        ):
            response = self.client.post(
                f"/authn/invite/{invitation.token}/",
                {
                    "email": invitation.email,
                    "first_name": "Race",
                    "last_name": "Candidate",
                    "password1": "StrongPass123!",
                    "password2": "StrongPass123!",
                },
            )

        self.assertEqual(response.status_code, 200)
        winner.refresh_from_db()
        winning_contact.refresh_from_db()
        invitation.refresh_from_db()
        self.assertTrue(winner.is_active)
        self.assertTrue(winner.is_staff)
        self.assertEqual(winner.access_level, Member.AccessLevel.FULL)
        self.assertEqual(winning_contact.member_id, winner.id)
        self.assertEqual(winning_contact.email_type, "secondary")
        self.assertEqual(Member.objects.count(), 1)
        self.assertEqual(invitation.accepted_by_id, winner.id)

    def test_post_reraises_unrelated_contact_insert_integrity_error(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        invitation = self._create_invitation(email="invite@example.com")

        with (
            patch.object(
                AcceptInvitationView,
                "_get_contact_for_update",
                side_effect=[None, None],
            ),
            patch(
                "apps.authn.endpoints.admin.membership.ContactEmail.objects.create",
                side_effect=IntegrityError("unrelated constraint"),
            ),
            self.assertRaises(IntegrityError),
        ):
            self.client.post(
                f"/authn/invite/{invitation.token}/",
                {
                    "email": invitation.email,
                    "first_name": "Race",
                    "last_name": "Candidate",
                    "password1": "StrongPass123!",
                    "password2": "StrongPass123!",
                },
            )

        self.assertEqual(Member.objects.count(), 0)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, AdminInvitation.Status.PENDING)
