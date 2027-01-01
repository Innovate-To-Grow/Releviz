"""Public authn views used by the URL configuration."""

from .endpoints.account.change_password import ChangePasswordView
from .endpoints.account.contact_emails import (
    ContactEmailDetailView,
    ContactEmailListCreateView,
)
from .endpoints.account.email_code import (
    AccountEmailsView,
    ChangePasswordCodeConfirmView,
    ChangePasswordCodeRequestView,
    ChangePasswordCodeVerifyView,
    DeleteAccountCodeConfirmView,
    DeleteAccountCodeRequestView,
    DeleteAccountCodeVerifyView,
)
from .endpoints.account.profile import ProfileView
from .endpoints.account.subscribe import SubscribeView
from .endpoints.account.unsubscribe_login import UnsubscribeAutoLoginView
from .endpoints.account.verification import (
    ContactEmailMakePrimaryView,
    ContactEmailRequestVerificationView,
    ContactEmailVerifyCodeView,
)
from .endpoints.admin.impersonate_login import ImpersonateLoginView
from .endpoints.admin.invitation import AcceptInvitationView
from .endpoints.admin_login import AdminLoginView
from .endpoints.auth.email_code import (
    EmailAuthRequestCodeView,
    EmailAuthVerifyCodeView,
    LoginCodeRequestView,
    LoginCodeVerifyView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PasswordResetVerifyView,
    RegisterResendCodeView,
    RegisterVerifyCodeView,
)
from .endpoints.auth.public_key import PublicKeyView
from .endpoints.auth.register import RegisterView
from .endpoints.sessions.login import LoginView
from .endpoints.sessions.logout import LogoutView
from .endpoints.sessions.session import SessionView
from .endpoints.sessions.sessions import AuthSessionsView
from .endpoints.sessions.token import PublicTokenRefreshView

__all__ = [
    "RegisterView",
    "SessionView",
    "AuthSessionsView",
    "RegisterVerifyCodeView",
    "RegisterResendCodeView",
    "LoginView",
    "LogoutView",
    "EmailAuthRequestCodeView",
    "EmailAuthVerifyCodeView",
    "LoginCodeRequestView",
    "LoginCodeVerifyView",
    "ProfileView",
    "AccountEmailsView",
    "ChangePasswordView",
    "ChangePasswordCodeRequestView",
    "ChangePasswordCodeVerifyView",
    "ChangePasswordCodeConfirmView",
    "DeleteAccountCodeRequestView",
    "DeleteAccountCodeVerifyView",
    "DeleteAccountCodeConfirmView",
    "PasswordResetRequestView",
    "PasswordResetVerifyView",
    "PasswordResetConfirmView",
    "PublicKeyView",
    "ContactEmailListCreateView",
    "ContactEmailDetailView",
    "ContactEmailRequestVerificationView",
    "ContactEmailVerifyCodeView",
    "ContactEmailMakePrimaryView",
    "PublicTokenRefreshView",
    "AcceptInvitationView",
    "AdminLoginView",
    "SubscribeView",
    "UnsubscribeAutoLoginView",
    "ImpersonateLoginView",
]
