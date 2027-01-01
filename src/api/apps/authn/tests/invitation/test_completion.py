from apps.authn.forms.invitation import AcceptInvitationForm
from apps.authn.models import Member
from apps.authn.models.members.admin_invitation import AdminInvitation
from apps.authn.tests.invitation.fixtures import AcceptInvitationViewCase


class CompletionTests(AcceptInvitationViewCase):
    def test_invitation_marked_accepted_after_success(self):
        invitation = self._create_invitation()
        self.client.post(
            f"/authn/invite/{invitation.token}/",
            {
                "email": invitation.email,
                "first_name": "Accepted",
                "last_name": "User",
                "password1": "StrongPass123!",
                "password2": "StrongPass123!",
            },
        )
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, AdminInvitation.Status.ACCEPTED)
        self.assertIsNotNone(invitation.accepted_by)
        self.assertIsNotNone(invitation.accepted_at)

    def test_post_password_mismatch_rejected(self):
        invitation = self._create_invitation()
        member_count_before = Member.objects.count()
        response = self.client.post(
            f"/authn/invite/{invitation.token}/",
            {
                "email": invitation.email,
                "first_name": "Mis",
                "last_name": "Match",
                "password1": "StrongPass123!",
                "password2": "DifferentPass456!",
            },
        )
        # Should re-render form, not create member
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Member.objects.count(), member_count_before)

    def test_name_fields_reject_lone_markup_delimiters(self):
        form = AcceptInvitationForm(
            data={
                "email": "invite@example.com",
                "first_name": "Less < Than",
                "last_name": "Greater > Than",
                "password1": "StrongPass123!",
                "password2": "StrongPass123!",
            }
        )

        self.assertFalse(form.is_valid())
        self.assertIn("HTML tags are not allowed.", form.errors["first_name"])
        self.assertIn("HTML tags are not allowed.", form.errors["last_name"])
