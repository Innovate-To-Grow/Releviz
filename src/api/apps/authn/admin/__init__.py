"""Register the authentication models in admin URL order."""

from django.contrib import admin
from django.contrib.auth.models import Group

from .contact_email import ContactEmailAdmin
from .invitation import AdminInvitationAdmin
from .member import MemberAdmin
from .security import BlacklistedTokenAdmin, OutstandingTokenAdmin, RSAKeypairAdmin

admin.site.unregister(Group)

__all__ = [
    "ContactEmailAdmin",
    "AdminInvitationAdmin",
    "MemberAdmin",
    "RSAKeypairAdmin",
    "BlacklistedTokenAdmin",
    "OutstandingTokenAdmin",
]
