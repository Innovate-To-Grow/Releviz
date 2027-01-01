from unittest.mock import MagicMock

from django.utils import timezone


def admin_invitation():
    invitation = MagicMock()
    invitation.email = "new-admin@example.com"
    invitation.expires_at = timezone.now() + timezone.timedelta(days=7)
    invitation.invited_by = None
    invitation.message = "Please help manage the spring event."
    invitation.get_acceptance_url.return_value = "https://admin.example.com/authn/invite/token/"
    invitation.get_role_display.return_value = "Admin"
    return invitation
