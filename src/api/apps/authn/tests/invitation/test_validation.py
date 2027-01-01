from django.test import override_settings
from django.utils import timezone

from apps.authn.models import ContactEmail, Member
from apps.authn.models.members.admin_invitation import AdminInvitation
from apps.authn.tests.invitation.fixtures import AcceptInvitationViewCase


class ValidationTests(AcceptInvitationViewCase):
    def test_get_valid_invitation_renders_form(self):
        invitation = self._create_invitation()
        response = self.client.get(f"/authn/invite/{invitation.token}/")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "invite@example.com")

    def test_get_invalid_token_returns_error(self):
        response = self.client.get("/authn/invite/nonexistent-token/")
        self.assertEqual(response.status_code, 400)

    def test_get_expired_invitation_returns_error(self):
        invitation = self._create_invitation(
            expires_at=timezone.now() - timezone.timedelta(days=1),
        )
        response = self.client.get(f"/authn/invite/{invitation.token}/")
        self.assertEqual(response.status_code, 400)

    def test_get_cancelled_invitation_returns_error(self):
        invitation = self._create_invitation(status=AdminInvitation.Status.CANCELLED)
        response = self.client.get(f"/authn/invite/{invitation.token}/")
        self.assertEqual(response.status_code, 400)

    def test_get_existing_verified_member_requires_post_confirmation(self):
        invitation = self._create_invitation(email="existing@example.com")
        member = Member.objects.create_user(
            password="StrongPass123!",
            first_name="Ex",
            last_name="Member",
            is_staff=False,
            is_active=True,
        )
        ContactEmail.objects.create(
            member=member, email_address="existing@example.com", email_type="primary", verified=True
        )
        response = self.client.get(f"/authn/invite/{invitation.token}/")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "existing@example.com")
        self.assertContains(response, "Grant admin access")
        member.refresh_from_db()
        self.assertFalse(member.is_staff)
        self.assertFalse(member.is_superuser)
        self.assertEqual(member.admin_apps, [])
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, AdminInvitation.Status.PENDING)

    def test_post_invalid_token_returns_error(self):
        response = self.client.post(
            "/authn/invite/nonexistent-token/",
            {"first_name": "A", "last_name": "B", "password1": "x", "password2": "x"},
        )
        self.assertEqual(response.status_code, 400)

    @override_settings(
        AUTH_RATE_LIMITS={
            "admin_invitation_accept": {
                "ip": {"limit": 1, "window": 60, "block": 30},
                "identity": {"limit": 1, "window": 60, "block": 30},
            }
        }
    )
    def test_post_rate_limited_returns_429(self):
        invitation = self._create_invitation(email="rl@example.com")
        payload = {"first_name": "A", "last_name": "B", "password1": "x", "password2": "x"}
        first = self.client.post(
            f"/authn/invite/{invitation.token}/",
            payload,
        )
        self.assertEqual(first.status_code, 200)
        response = self.client.post(f"/authn/invite/{invitation.token}/", payload)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "30")

    def test_post_creates_staff_member(self):
        invitation = self._create_invitation()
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
        member = ContactEmail.objects.get(email_address="invite@example.com").member
        self.assertTrue(member.is_staff)
        self.assertTrue(member.is_superuser)
        self.assertTrue(member.is_active)
        # Accepted invitations grant the single admin role immediately.
        self.assertEqual(member.admin_apps, [])
        self.assertTrue(member.can_access_app("scheduling"))
        self.assertTrue(member.can_access_app("authn"))
