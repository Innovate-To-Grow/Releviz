from unittest.mock import patch

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.invitation.fixtures import AcceptInvitationViewCase


class ExistingMembersTests(AcceptInvitationViewCase):
    def test_post_rechecks_invitation_after_form_validation(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        invitation = self._create_invitation()
        member_count = Member.objects.count()
        with patch.object(
            AcceptInvitationView,
            "_get_invitation",
            side_effect=[invitation, None],
        ):
            response = self.client.post(
                f"/authn/invite/{invitation.token}/",
                {
                    "email": invitation.email,
                    "first_name": "Race",
                    "last_name": "Loser",
                    "password1": "StrongPass123!",
                    "password2": "StrongPass123!",
                },
            )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Member.objects.count(), member_count)

    def test_post_existing_member_upgrades_to_staff(self):
        existing = Member.objects.create_user(
            password="StrongPass123!",
            is_staff=False,
        )
        ContactEmail.objects.create(
            member=existing, email_address="invite@example.com", email_type="primary", verified=True
        )
        invitation = self._create_invitation(email="invite@example.com")
        response = self.client.post(
            f"/authn/invite/{invitation.token}/",
            {
                "email": "invite@example.com",
                "first_name": "Ignored",
                "last_name": "Ignored",
                "password1": "StrongPass123!",
                "password2": "StrongPass123!",
            },
        )
        self.assertEqual(response.status_code, 200)
        existing.refresh_from_db()
        self.assertTrue(existing.is_staff)
        self.assertTrue(existing.is_superuser)
        self.assertEqual(existing.admin_apps, [])
        self.assertTrue(existing.can_access_app("core"))
        self.assertTrue(existing.can_access_app("mail"))

    def test_post_existing_member_rechecks_locked_invitation(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        existing = Member.objects.create_user(password="StrongPass123!", is_active=True)
        ContactEmail.objects.create(
            member=existing,
            email_address="invite@example.com",
            email_type="primary",
            verified=True,
        )
        invitation = self._create_invitation(email="invite@example.com")

        with patch.object(
            AcceptInvitationView,
            "_get_invitation",
            side_effect=[invitation, None],
        ):
            response = self.client.post(f"/authn/invite/{invitation.token}/")

        self.assertEqual(response.status_code, 400)
        existing.refresh_from_db()
        self.assertFalse(existing.is_staff)

    def test_post_existing_member_rechecks_locked_contact(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        existing = Member.objects.create_user(password="StrongPass123!", is_active=True)
        ContactEmail.objects.create(
            member=existing,
            email_address="invite@example.com",
            email_type="primary",
            verified=True,
        )
        invitation = self._create_invitation(email="invite@example.com")

        with (
            patch.object(
                AcceptInvitationView,
                "_get_invitation",
                side_effect=[invitation, invitation],
            ),
            patch.object(
                AcceptInvitationView,
                "_get_verified_member",
                side_effect=[existing, None],
            ),
        ):
            response = self.client.post(f"/authn/invite/{invitation.token}/")

        self.assertEqual(response.status_code, 400)
        existing.refresh_from_db()
        self.assertFalse(existing.is_staff)

    def test_post_form_race_upgrades_newly_verified_member(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        existing = Member.objects.create_user(password="StrongPass123!", is_active=True)
        ContactEmail.objects.create(
            member=existing,
            email_address="invite@example.com",
            email_type="primary",
            verified=True,
        )
        invitation = self._create_invitation(email="invite@example.com")

        with patch.object(
            AcceptInvitationView,
            "_get_verified_member",
            side_effect=[None, existing],
        ):
            response = self.client.post(
                f"/authn/invite/{invitation.token}/",
                {
                    "email": invitation.email,
                    "first_name": "Race",
                    "last_name": "Winner",
                    "password1": "StrongPass123!",
                    "password2": "StrongPass123!",
                },
            )

        self.assertEqual(response.status_code, 200)
        existing.refresh_from_db()
        self.assertTrue(existing.is_staff)
        self.assertEqual(Member.objects.count(), 1)
