from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase
from django.utils import timezone


class EmailSenderBranchTests(SimpleTestCase):
    def test_notification_sender_forwards_optional_provider_hooks(self):
        from apps.authn.services.email import send_email as senders

        callback = MagicMock()
        with (
            patch.object(senders, "render_to_string", return_value="<p>body</p>"),
            patch("apps.authn.services.email.transport._send_via_ses", return_value=True) as send,
        ):
            self.assertTrue(
                senders.send_notification_email(
                    recipient="user@example.com",
                    subject="Subject",
                    template="template.html",
                    context={},
                    before_provider_call=callback,
                    raise_provider_errors=True,
                )
            )
        self.assertIs(send.call_args.kwargs["before_provider_call"], callback)
        self.assertTrue(send.call_args.kwargs["raise_provider_errors"])

    def test_invitation_without_inviter_uses_team_name(self):
        from apps.authn.services.email import send_email as senders

        invitation = SimpleNamespace(
            invited_by=None,
            expires_at=timezone.now() + timedelta(days=1),
            message="",
            email="invitee@example.com",
            get_role_display=lambda: "Admin",
            get_acceptance_url=lambda request: "https://example.com/accept",
        )
        with (
            patch.object(senders, "render_branded_email", return_value="body") as render,
            patch("apps.authn.services.email.transport._send_via_ses", return_value=True),
        ):
            senders.send_admin_invitation_email(invitation=invitation)
        self.assertIn("The Releviz team", render.call_args.kwargs["preheader"])

    def test_invitation_with_unnamed_inviter_falls_back_to_string(self):
        from apps.authn.services.email import send_email as senders

        class Inviter:
            def get_full_name(self):
                return ""

            def __str__(self):
                return "fallback inviter"

        invitation = SimpleNamespace(
            invited_by=Inviter(),
            expires_at=timezone.now() + timedelta(days=1),
            message="Message",
            email="invitee@example.com",
            get_role_display=lambda: "Admin",
            get_acceptance_url=lambda request: "https://example.com/accept",
        )
        with (
            patch.object(senders, "render_branded_email", return_value="body") as render,
            patch("apps.authn.services.email.transport._send_via_ses", return_value=True),
        ):
            senders.send_admin_invitation_email(invitation=invitation)
        self.assertIn("fallback inviter", render.call_args.kwargs["preheader"])

    def test_transport_runs_before_provider_callback(self):
        from apps.authn.services.email import transport

        callback = MagicMock()
        client = MagicMock()
        credentials = SimpleNamespace(
            region="us-east-1", access_key_id="key", secret_access_key="secret"
        )
        with (
            patch.object(transport, "resolve_aws_credentials", return_value=credentials),
            patch("apps.authn.services.email.transport.boto3.client", return_value=client),
        ):
            self.assertTrue(
                transport._send_via_ses(
                    recipient="user@example.com",
                    subject="Subject",
                    html_body="body",
                    source_address="from@example.com",
                    before_provider_call=callback,
                )
            )
        callback.assert_called_once_with()
