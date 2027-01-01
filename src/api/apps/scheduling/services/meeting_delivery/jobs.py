"""Delivery jobs and requests for final meeting notifications."""

import hashlib
import json

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import EmailAttachment, enqueue_email_job
from apps.scheduling.models import Event, FinalMeeting
from apps.scheduling.services.meeting_delivery.messages import (
    final_cancellation_body,
    final_cancellation_html_body,
    final_confirmation_body,
    final_confirmation_html_body,
)
from apps.scheduling.services.messages.ics import final_meeting_ics


def final_request_fingerprint(event: Event, normalized: dict) -> str:
    payload = {
        "startsAt": normalized["starts_at"].isoformat(),
        "endsAt": normalized["ends_at"].isoformat(),
        "timezone": event.timezone,
        "channel": normalized["channel"],
        "location": normalized["location"],
    }
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _confirmation_job_key(event: Event, sequence: int, recipient: str) -> str:
    recipient_hash = hashlib.sha256(recipient.encode()).hexdigest()[:24]
    return f"final-confirmation:{event.event_id}:{sequence}:{recipient_hash}"


def _cancellation_job_key(event: Event, sequence: int, recipient: str) -> str:
    recipient_hash = hashlib.sha256(recipient.encode()).hexdigest()[:24]
    return f"final-cancellation:{event.event_id}:{sequence}:{recipient_hash}"


def _message_id(prefix: str, event: Event, sequence: int, recipient: str) -> str:
    recipient_hash = hashlib.sha256(recipient.encode()).hexdigest()[:16]
    return f"<{prefix}-{event.event_id}-{sequence}-{recipient_hash}@releviz.local>"


def final_confirmation_parts(
    event: Event,
    meeting: FinalMeeting,
    recipient: str,
) -> tuple[str, str, str, list[EmailAttachment]]:
    """Subject, text, HTML, and calendar invitation confirming ``meeting`` to ``recipient``."""

    attachment = final_meeting_ics(event, meeting, attendee=recipient)
    return (
        f"Confirmed: {event.name}",
        final_confirmation_body(event, meeting),
        final_confirmation_html_body(event, meeting),
        [attachment],
    )


def final_cancellation_parts(
    event: Event,
    meeting: FinalMeeting,
    recipient: str,
) -> tuple[str, str, str, list[EmailAttachment]]:
    """Subject, text, HTML, and calendar cancellation telling ``recipient`` it is off."""

    attachment = final_meeting_ics(event, meeting, canceled=True, attendee=recipient)
    return (
        f"Scheduling reopened: {event.name}",
        final_cancellation_body(event, meeting),
        final_cancellation_html_body(event, meeting),
        [attachment],
    )


def enqueue_final_confirmation_jobs(
    event: Event,
    meeting: FinalMeeting,
    recipients: list[str],
) -> list[EmailDeliveryJob]:
    jobs = []
    for recipient in recipients:
        subject, body, html_body, attachments = final_confirmation_parts(event, meeting, recipient)
        job, _created = enqueue_email_job(
            idempotency_key=_confirmation_job_key(
                event,
                meeting.calendar_sequence,
                recipient,
            ),
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            recipient=recipient,
            subject=subject,
            body=body,
            html_body=html_body,
            attachments=attachments,
            message_id=_message_id(
                "final",
                event,
                meeting.calendar_sequence,
                recipient,
            ),
            event=event,
        )
        jobs.append(job)
    return jobs


def enqueue_final_cancellation_jobs(
    event: Event,
    meeting: FinalMeeting,
    recipients: list[str],
) -> list[EmailDeliveryJob]:
    jobs = []
    for recipient in recipients:
        subject, body, html_body, attachments = final_cancellation_parts(event, meeting, recipient)
        job, _created = enqueue_email_job(
            idempotency_key=_cancellation_job_key(
                event,
                meeting.calendar_sequence,
                recipient,
            ),
            message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION,
            recipient=recipient,
            subject=subject,
            body=body,
            html_body=html_body,
            attachments=attachments,
            message_id=_message_id(
                "final-cancel",
                event,
                meeting.calendar_sequence,
                recipient,
            ),
            event=event,
        )
        jobs.append(job)
    return jobs
