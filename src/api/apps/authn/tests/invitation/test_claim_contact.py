from django.utils import timezone

from apps.authn.models import ContactEmail, Member
from apps.authn.models.members.admin_invitation import AdminInvitation
from apps.authn.tests.invitation.fixtures import AcceptInvitationViewCase


class ClaimContactTests(AcceptInvitationViewCase):
    def test_locked_expired_invitation_is_marked_expired(self):
        from apps.authn.endpoints.admin.invitation import AcceptInvitationView

        invitation = self._create_invitation(
            expires_at=timezone.now() - timezone.timedelta(seconds=1),
        )

        self.assertIsNone(AcceptInvitationView()._get_invitation(invitation.token, for_update=True))
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, AdminInvitation.Status.EXPIRED)

    def test_post_existing_inactive_verified_member_upgrades_and_activates(self):
        existing = Member.objects.create_user(
            password="StrongPass123!",
            is_active=False,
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
        self.assertTrue(existing.is_active)

    def test_post_claims_existing_unclaimed_contact_email(self):
        ContactEmail.objects.create(
            member=None,
            email_address="invite@example.com",
            email_type="other",
            subscribe=False,
            verified=False,
        )
        invitation = self._create_invitation(email="invite@example.com")

        response = self.client.post(
            f"/authn/invite/{invitation.token}/",
            {
                "email": "invite@example.com",
                "first_name": "Staff",
                "last_name": "User",
                "password1": "StrongPass123!",
                "password2": "StrongPass123!",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(ContactEmail.objects.filter(email_address="invite@example.com").count(), 1)
        contact = ContactEmail.objects.get(email_address="invite@example.com")
        self.assertEqual(contact.email_type, "primary")
        self.assertTrue(contact.verified)
        self.assertFalse(contact.subscribe)
        self.assertTrue(contact.member.is_staff)

    def test_post_reclaims_unverified_contact_email_from_other_member(self):
        other = Member.objects.create_user(
            password="StrongPass123!", is_active=True, is_staff=False
        )
        ContactEmail.objects.create(
            member=other,
            email_address="invite@example.com",
            email_type="secondary",
            verified=False,
        )
        invitation = self._create_invitation(email="invite@example.com")

        response = self.client.post(
            f"/authn/invite/{invitation.token}/",
            {
                "email": "invite@example.com",
                "first_name": "Staff",
                "last_name": "User",
                "password1": "StrongPass123!",
                "password2": "StrongPass123!",
            },
        )

        self.assertEqual(response.status_code, 200)
        other.refresh_from_db()
        self.assertFalse(other.is_staff)
        contact = ContactEmail.objects.get(email_address="invite@example.com")
        self.assertNotEqual(contact.member_id, other.id)
        self.assertTrue(contact.member.is_staff)
        self.assertEqual(contact.email_type, "primary")
        self.assertTrue(contact.verified)
