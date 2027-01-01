from __future__ import annotations

import logging

from apps.mail.models import EmailMessageLog

logger = logging.getLogger("apps.mail.services")


def _log_each(
    *,
    recipients: list[str],
    subject: str,
    message_type: str,
    status: str,
    provider_message_id: str = "",
    error: str = "",
    event=None,
    invitation=None,
    delivery_job=None,
) -> None:
    EmailMessageLog.objects.bulk_create(
        [
            EmailMessageLog(
                message_type=message_type,
                recipient=recipient,
                subject=subject,
                status=status,
                provider_message_id=provider_message_id,
                error=error,
                event=event,
                invitation=invitation,
                delivery_job=delivery_job,
            )
            for recipient in recipients
        ]
    )


def _safe_log_each(**kwargs) -> None:
    try:
        _log_each(**kwargs)
    except Exception:  # noqa: BLE001 - delivery state remains authoritative
        logger.exception(
            "email_message_log_failed",
            extra={
                "message_type": kwargs.get("message_type"),
                "recipient_count": len(kwargs.get("recipients") or []),
            },
        )
