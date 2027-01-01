"""Mail composition, persisted delivery, and worker operations."""

from apps.mail.messages.transport import (
    EmailAttachment,
    EmailDeliveryError,
    active_provider_config,
    delivered_html_body,
    frontend_url,
    sender_addresses,
)
from apps.mail.services.dispatch import dispatch_email_job
from apps.mail.services.log import logger
from apps.mail.services.queue import enqueue_email_job
from apps.mail.services.recovery import email_delivery_summary, retry_uncertain_email_job
from apps.mail.services.send import send_email_message
from apps.mail.services.workers import dispatch_due_email_jobs

__all__ = [
    "EmailAttachment",
    "EmailDeliveryError",
    "active_provider_config",
    "delivered_html_body",
    "dispatch_due_email_jobs",
    "dispatch_email_job",
    "email_delivery_summary",
    "enqueue_email_job",
    "frontend_url",
    "logger",
    "retry_uncertain_email_job",
    "send_email_message",
    "sender_addresses",
]
