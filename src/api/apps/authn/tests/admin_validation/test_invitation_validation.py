from __future__ import annotations

from unittest.mock import patch

from django.contrib.admin.sites import AdminSite
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.authn.models import AdminInvitation
from apps.authn.tests.admin_edge_cases.fixtures import _request
from apps.authn.tests.support.members import member_with_optional_contact


class InvitationBranchTests(TestCase):
    def test_resend_delivery_failure_does_not_report_sent_or_skipped(self):
        from apps.authn.admin.invitation import AdminInvitationAdmin

        staff = member_with_optional_contact(is_active=True, is_staff=True, is_superuser=True)
        invitation = AdminInvitation.objects.create(
            email="invitee@example.com",
            role=AdminInvitation.Role.ADMIN,
            token=AdminInvitation.generate_token(),
            invited_by=staff,
            status=AdminInvitation.Status.PENDING,
            expires_at=timezone.now() + timezone.timedelta(days=1),
        )
        request = _request(staff)
        model_admin = AdminInvitationAdmin(AdminInvitation, AdminSite())
        with patch(
            "apps.authn.services.email.send_admin_invitation_email",
            side_effect=RuntimeError("provider down"),
        ):
            model_admin.resend_invitations(
                request, AdminInvitation.objects.filter(pk=invitation.pk)
            )
        messages = [str(message) for message in request._messages]
        self.assertEqual(len(messages), 1)
        self.assertIn("could not be sent", messages[0])


class InvitationFormBranchTests(SimpleTestCase):
    def test_clean_without_valid_password_skips_password_validation(self):
        from apps.authn.forms.invitation import AcceptInvitationForm

        form = AcceptInvitationForm(data={})
        self.assertFalse(form.is_valid())
        self.assertIn("password1", form.errors)
