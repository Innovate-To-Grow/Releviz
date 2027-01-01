"""Serializers for email-code auth flows."""

from apps.authn.serializers.email_code.auth import (
    UnifiedEmailAuthRequestSerializer,
    UnifiedEmailAuthVerifySerializer,
)
from apps.authn.serializers.email_code.change_password import (
    ChangePasswordCodeConfirmSerializer,
    ChangePasswordCodeRequestSerializer,
    ChangePasswordCodeVerifySerializer,
)
from apps.authn.serializers.email_code.deletion import (
    DeleteAccountCodeConfirmSerializer,
    DeleteAccountCodeRequestSerializer,
    DeleteAccountCodeVerifySerializer,
)
from apps.authn.serializers.email_code.passwords import (
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PasswordResetVerifySerializer,
)
from apps.authn.serializers.email_code.registration import (
    LoginCodeRequestSerializer,
    LoginCodeVerifySerializer,
    RegisterResendCodeSerializer,
    RegisterVerifyCodeSerializer,
)

from .account import AccountEmailsSerializer

__all__ = [
    "AccountEmailsSerializer",
    "ChangePasswordCodeConfirmSerializer",
    "ChangePasswordCodeRequestSerializer",
    "ChangePasswordCodeVerifySerializer",
    "DeleteAccountCodeConfirmSerializer",
    "DeleteAccountCodeRequestSerializer",
    "DeleteAccountCodeVerifySerializer",
    "LoginCodeRequestSerializer",
    "LoginCodeVerifySerializer",
    "PasswordResetConfirmSerializer",
    "PasswordResetRequestSerializer",
    "PasswordResetVerifySerializer",
    "RegisterResendCodeSerializer",
    "RegisterVerifyCodeSerializer",
    "UnifiedEmailAuthRequestSerializer",
    "UnifiedEmailAuthVerifySerializer",
]
