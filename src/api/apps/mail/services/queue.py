from __future__ import annotations

from apps.core.services.aws.crypto import decrypt_secret, encrypt_secret
from apps.mail.messages.transport import EmailAttachment, EmailDeliveryError, _clean_header
from apps.mail.models import EmailDeliveryJob


def _serialize_attachments(attachments: list[EmailAttachment] | None) -> list[dict]:
    return [
        {
            "filename": attachment.filename,
            "content": attachment.content,
            "mimetype": attachment.mimetype,
        }
        for attachment in attachments or []
    ]


def _deserialize_attachments(attachments: list[dict]) -> list[EmailAttachment]:
    return [
        EmailAttachment(
            filename=str(attachment["filename"]),
            content=str(attachment["content"]),
            mimetype=str(attachment["mimetype"]),
        )
        for attachment in attachments
    ]


def enqueue_email_job(
    *,
    idempotency_key: str,
    message_type: str,
    recipient: str,
    subject: str,
    body: str,
    message_id: str,
    event=None,
    invitation=None,
    member=None,
    auth_challenge=None,
    html_body: str = "",
    attachments: list[EmailAttachment] | None = None,
    max_attempts: int = 5,
    encrypt_content: bool = False,
) -> tuple[EmailDeliveryJob, bool]:
    normalized_recipient = recipient.strip().lower()
    if not normalized_recipient:
        raise ValueError("An email delivery job requires a recipient.")
    if event is None and member is None:
        raise ValueError("An email delivery job must belong to an event or member.")
    stored_body = encrypt_secret(body) if encrypt_content else body
    stored_html_body = encrypt_secret(html_body) if encrypt_content and html_body else html_body
    defaults = {
        "message_type": message_type,
        "recipient": normalized_recipient,
        "subject": _clean_header(subject),
        "body": stored_body,
        "html_body": stored_html_body,
        "content_encrypted": encrypt_content,
        "attachments": _serialize_attachments(attachments),
        "message_id": _clean_header(message_id),
        "event": event,
        "invitation": invitation,
        "member": member,
        "auth_challenge": auth_challenge,
        "max_attempts": max_attempts,
    }
    job, created = EmailDeliveryJob.objects.get_or_create(
        idempotency_key=idempotency_key,
        defaults=defaults,
    )
    if not created:
        expected = {
            field: value for field, value in defaults.items() if field not in {"body", "html_body"}
        }
        actual_body = decrypt_secret(job.body) if job.content_encrypted else job.body
        actual_html_body = (
            decrypt_secret(job.html_body)
            if job.content_encrypted and job.html_body
            else job.html_body
        )
        if (
            actual_body != body
            or actual_html_body != html_body
            or any(getattr(job, field) != value for field, value in expected.items())
        ):
            raise ValueError("Email delivery idempotency key was reused with different content.")
    return job, created


def _delivery_content(job: EmailDeliveryJob) -> tuple[str, str]:
    if not job.content_encrypted:
        return job.body, job.html_body
    body = decrypt_secret(job.body)
    html_body = decrypt_secret(job.html_body) if job.html_body else ""
    if (job.body and not body) or (job.html_body and not html_body):
        raise EmailDeliveryError("Encrypted email content could not be decrypted.")
    return body, html_body
