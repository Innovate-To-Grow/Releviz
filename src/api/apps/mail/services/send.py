from __future__ import annotations

from django.conf import settings

from apps.mail.messages.terminal_output import print_email_to_terminal
from apps.mail.messages.transport import (
    EmailAttachment,
    EmailDeliveryError,
    _message,
    _send_with_ses,
    active_provider_config,
    delivered_html_body,
    sender_addresses,
)
from apps.mail.models import EmailMessageLog, EmailProviderConfig
from apps.mail.services.log import _safe_log_each


def send_email_message(
    *,
    subject: str,
    body: str,
    recipients: list[str],
    message_type: str,
    html_body: str = "",
    attachments: list[EmailAttachment] | None = None,
    event=None,
    invitation=None,
    provider_config: EmailProviderConfig | None = None,
    message_id: str = "",
    delivery_job=None,
    before_provider_call=None,
) -> str:
    clean_recipients = [recipient.strip().lower() for recipient in recipients if recipient.strip()]
    if not clean_recipients:
        raise EmailDeliveryError("At least one recipient is required.")

    html_body = delivered_html_body(subject=subject, body=body, html_body=html_body)
    config = provider_config or active_provider_config()
    from_email, reply_to = sender_addresses(config)
    message = _message(
        subject=subject,
        body=body,
        html_body=html_body,
        recipients=clean_recipients,
        from_email=from_email,
        reply_to=reply_to,
        attachments=attachments,
        message_id=message_id,
    )

    try:
        if getattr(settings, "PRINT_EMAILS_TO_TERMINAL", False):
            html_alternative = next(
                (content for content, mimetype in message.alternatives if mimetype == "text/html"),
                "",
            )
            print_email_to_terminal(
                subject=message.subject,
                from_email=message.from_email,
                recipients=list(message.to),
                body=message.body,
                html_body=html_alternative,
                reply_to=", ".join(message.reply_to or []),
                message_id=message.extra_headers.get("Message-ID", ""),
                attachment_names=[attachment[0] for attachment in message.attachments],
                message_type=message_type,
            )
            provider_message_id = "terminal"
        elif getattr(settings, "USE_SES_EMAIL_PROVIDER", False):
            if config is None:
                raise EmailDeliveryError("No active AWS SES email provider is configured.")
            provider_message_id = _send_with_ses(
                message,
                before_provider_call=before_provider_call,
            )
        else:
            if before_provider_call is not None:
                before_provider_call()
            sent_count = message.send(fail_silently=False)
            if sent_count == 0:
                raise EmailDeliveryError("Django email backend did not send the message.")
            provider_message_id = ""
    except Exception as exc:  # noqa: BLE001
        error = str(exc)
        _safe_log_each(
            recipients=clean_recipients,
            subject=subject,
            message_type=message_type,
            status=EmailMessageLog.Status.FAILED,
            error=error,
            event=event,
            invitation=invitation,
            delivery_job=delivery_job,
        )
        if isinstance(exc, EmailDeliveryError):
            raise
        raise EmailDeliveryError(error) from exc

    _safe_log_each(
        recipients=clean_recipients,
        subject=subject,
        message_type=message_type,
        status=EmailMessageLog.Status.SENT,
        provider_message_id=provider_message_id,
        event=event,
        invitation=invitation,
        delivery_job=delivery_job,
    )
    return provider_message_id
