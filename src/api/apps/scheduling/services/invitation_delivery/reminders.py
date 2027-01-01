from django.conf import settings
from django.db import transaction

from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event
from apps.scheduling.services.events.lifecycle import response_write_error
from apps.scheduling.services.invitation_delivery.jobs import _request_result, security_logger
from apps.scheduling.services.invitations.errors import EventEmailRequestError
from apps.scheduling.services.invitations.reminders import (
    cycle_reminder_job_ids,
    enqueue_reminder_job,
    reminder_candidates,
    reminder_cycle,
)
from apps.scheduling.services.messages.fingerprints import payload_fingerprint


@transaction.atomic
def enqueue_manual_reminders(
    *,
    event: Event,
    requested_by,
    idempotency_key,
) -> dict:
    event = Event.objects.select_for_update().get(pk=event.pk)
    if event.organizer_id != requested_by.pk:
        raise EventEmailRequestError(
            "Only the organizer can send reminders.",
            status_code=403,
        )
    write_error = response_write_error(event)
    if write_error:
        raise EventEmailRequestError(write_error, status_code=409)

    fingerprint = payload_fingerprint(
        {
            "operation": EmailDeliveryRequest.Operation.REMINDER,
            "cycle": reminder_cycle(event),
        }
    )
    previous = (
        EmailDeliveryRequest.objects.filter(
            event=event,
            operation=EmailDeliveryRequest.Operation.REMINDER,
            idempotency_key=idempotency_key,
        )
        .prefetch_related("jobs__invitation")
        .first()
    )
    if previous is not None:
        if previous.request_fingerprint != fingerprint:
            security_logger.warning(
                "event_email_idempotency_conflict",
                extra={
                    "event_id": str(event.pk),
                    "operation": EmailDeliveryRequest.Operation.REMINDER,
                    "requested_by": str(requested_by.pk),
                },
            )
            raise EventEmailRequestError(
                "This idempotency key belongs to an earlier reminder cycle.",
                status_code=409,
            )
        return _request_result(previous, event=event, idempotent=True)

    invitations = list(reminder_candidates(event).select_related("event").order_by("email"))
    if not event.reminders_enabled:
        invitations = []
    maximum = settings.REMINDER_MAX_RECIPIENTS
    if len(invitations) > maximum:
        raise EventEmailRequestError(
            f"A reminder request can include at most {maximum} recipients.",
        )

    # Nobody this cycle already reminded is emailed again, even when the
    # reminder reads differently now: the rule the preview counts with. Their
    # newest reminder stands for them in this request.
    reminded = cycle_reminder_job_ids(event, [invitation.pk for invitation in invitations])
    job_ids = []
    created_job_count = 0
    for invitation in invitations:
        if invitation.pk in reminded:
            job_ids.append(reminded[invitation.pk])
            continue
        job, created = enqueue_reminder_job(invitation)
        job_ids.append(job.pk)
        created_job_count += int(created)

    request_record = EmailDeliveryRequest.objects.create(
        event=event,
        requested_by=requested_by,
        operation=EmailDeliveryRequest.Operation.REMINDER,
        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
        recipient_count=len(job_ids),
        created_job_count=created_job_count,
    )
    request_record.jobs.add(*job_ids)
    security_logger.info(
        "event_email_request_created",
        extra={
            "event_id": str(event.pk),
            "operation": EmailDeliveryRequest.Operation.REMINDER,
            "requested_by": str(requested_by.pk),
            "recipient_count": len(job_ids),
            "created_job_count": created_job_count,
        },
    )
    return _request_result(request_record, event=event, idempotent=False)
