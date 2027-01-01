from __future__ import annotations

import re
from dataclasses import dataclass
from email.utils import make_msgid
from urllib.parse import urlencode

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

from apps.core.services.aws.provider_outcomes import NO_PROVIDER_RETRIES, classify_aws_send_failure
from apps.mail.messages.email_templates import render_branded_email
from apps.mail.models import EmailProviderConfig


class EmailDeliveryError(RuntimeError):
    def __init__(self, message: str, *, outcome: str = ""):
        super().__init__(message)
        self.outcome = outcome


@dataclass(frozen=True)
class EmailAttachment:
    filename: str
    content: str
    mimetype: str


def _clean_header(value: str) -> str:
    return re.sub(r"[\r\n]+", " ", str(value or "")).strip()


def active_provider_config() -> EmailProviderConfig | None:
    return EmailProviderConfig.objects.filter(is_active=True).first()


def frontend_url(path: str, **params) -> str:
    base = (getattr(settings, "FRONTEND_URL", "") or getattr(settings, "BACKEND_URL", "")).rstrip(
        "/"
    )
    query = f"?{urlencode(params)}" if params else ""
    return f"{base}{path}{query}" if base else f"{path}{query}"


def _message(
    *,
    subject: str,
    body: str,
    recipients: list[str],
    from_email: str,
    reply_to: str = "",
    html_body: str = "",
    attachments: list[EmailAttachment] | None = None,
    message_id: str = "",
) -> EmailMultiAlternatives:
    message = EmailMultiAlternatives(
        subject=_clean_header(subject),
        body=body,
        from_email=from_email,
        to=recipients,
        reply_to=[reply_to] if reply_to else None,
        headers={"Message-ID": _clean_header(message_id) or make_msgid(domain="releviz.local")},
    )
    if html_body:
        message.attach_alternative(html_body, "text/html")
    for attachment in attachments or []:
        message.attach(attachment.filename, attachment.content, attachment.mimetype)
    return message


def _send_with_ses(message: EmailMultiAlternatives, *, before_provider_call=None) -> str:
    from apps.core.services.aws.credentials import (
        AwsCredentialsError,
        resolve_aws_credentials,
    )

    try:
        creds = resolve_aws_credentials("ses")
    except AwsCredentialsError as exc:
        raise EmailDeliveryError(
            "AWS SES credentials are not configured. Add an active AWS Credential Config first."
        ) from exc

    try:
        import boto3
    except ImportError as exc:  # pragma: no cover - dependency is installed in supported envs
        raise EmailDeliveryError("boto3 is required for AWS SES email delivery.") from exc

    client = boto3.client(
        "ses",
        region_name=creds.region,
        aws_access_key_id=creds.access_key_id,
        aws_secret_access_key=creds.secret_access_key,
        config=NO_PROVIDER_RETRIES,
    )
    raw_message = message.message().as_bytes()
    if before_provider_call is not None:
        before_provider_call()
    try:
        response = client.send_raw_email(
            Source=message.from_email,
            Destinations=list(message.to),
            RawMessage={"Data": raw_message},
        )
    except Exception as exc:  # noqa: BLE001 - classify the provider outcome centrally
        outcome, error = classify_aws_send_failure(exc, provider="SES")
        raise EmailDeliveryError(error, outcome=outcome) from exc
    return response.get("MessageId", "")


def sender_addresses(config: EmailProviderConfig | None) -> tuple[str, str]:
    """The From and Reply-To addresses an email goes out with.

    The provider's own when one is configured, else the site default sender
    and no Reply-To.
    """

    if config is None:
        return getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@releviz.local"), ""
    return config.from_email, config.reply_to_email


def delivered_html_body(*, subject: str, body: str, html_body: str) -> str:
    """The HTML part an email goes out with: its own, else the text in the branded layout."""

    if html_body:
        return html_body
    return render_branded_email(
        title=_clean_header(subject),
        preheader=_clean_header(subject),
        paragraphs=(body,),
    )
