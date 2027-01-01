"""Tests for AcceptInvitationView (Django view, not DRF)."""

from django.test import TestCase
from django.utils import timezone

from apps.authn.models.members.admin_invitation import AdminInvitation


class AcceptInvitationViewCase(TestCase):
    # noinspection PyMethodMayBeStatic
    def _create_invitation(
        self, email="invite@example.com", role=AdminInvitation.Role.ADMIN, **kwargs
    ):
        defaults = {
            "email": email,
            "token": AdminInvitation.generate_token(),
            "role": role,
            "status": AdminInvitation.Status.PENDING,
            "expires_at": timezone.now() + timezone.timedelta(days=7),
        }
        defaults.update(kwargs)
        return AdminInvitation.objects.create(**defaults)
