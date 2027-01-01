"""Idempotent enqueueing of invitation and reminder delivery requests."""

import hashlib
import logging

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.mail.services import enqueue_email_job
from apps.scheduling.models import Event, EventInvitation
from apps.scheduling.services.invitations.messages import event_email_parts
from apps.scheduling.services.messages.fingerprints import email_content_fingerprint

security_logger = logging.getLogger("releviz.security")


def _enqueue_invitation_job(
    invitation: EventInvitation,
    *,
    request_key="",
) -> tuple[EmailDeliveryJob, bool]:
    event = invitation.event
    subject, body, html_body, attachments = event_email_parts(invitation, reminder=False)
    content_fingerprint = email_content_fingerprint(
        subject=subject,
        body=body,
        html_body=html_body,
        attachments=attachments,
    )
    delivery_fingerprint = hashlib.sha256(
        f"{content_fingerprint}:{request_key}".encode()
    ).hexdigest()
    return enqueue_email_job(
        idempotency_key=(f"invitation:{event.event_id}:{invitation.pk}:{delivery_fingerprint}"),
        message_type=EmailMessageLog.MessageType.INVITATION,
        recipient=invitation.email,
        subject=subject,
        body=body,
        html_body=html_body,
        attachments=attachments,
        message_id=(
            f"<invitation-{event.event_id}-{invitation.pk}-"
            f"{delivery_fingerprint[:16]}@releviz.local>"
        ),
        event=event,
        invitation=invitation,
    )


def _request_result(
    request_record: EmailDeliveryRequest,
    *,
    event: Event,
    idempotent: bool,
    hydrate: bool = True,
) -> dict:
    jobs = []
    invitations = []
    if hydrate:
        jobs = list(
            request_record.jobs.select_related("invitation").order_by("recipient", "created_at")
        )
        invitation_ids = request_record.jobs.exclude(invitation_id__isnull=True).values_list(
            "invitation_id",
            flat=True,
        )
        invitations = list(EventInvitation.objects.filter(pk__in=invitation_ids).order_by("email"))
    return {
        "event": event,
        "request": request_record,
        "jobs": jobs,
        "invitations": invitations,
        "createdJobCount": request_record.created_job_count,
        "idempotent": idempotent,
    }
