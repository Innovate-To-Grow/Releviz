import logging
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event, EventDeletionRecord
from apps.scheduling.services.events.mutations import (
    _fingerprint,
    _require_expected_version,
    _require_idempotency_key,
)
from apps.scheduling.services.events.types import EventManagementError
from apps.scheduling.services.roster.managed_members import (
    delete_organizer_managed_members,
    organizer_managed_member_ids,
)

from .types import EventDeleteResult

logger = logging.getLogger("apps.scheduling.services.events.mutations")


@transaction.atomic
def delete_event(*, organizer, code, data) -> EventDeleteResult:
    expected_version = _require_expected_version(data)
    idempotency_key = _require_idempotency_key(data)
    confirmation = data.get("confirmation")
    request_fingerprint = _fingerprint(
        {
            "code": code,
            "expectedVersion": expected_version,
            "confirmation": confirmation,
        }
    )

    event = Event.objects.select_for_update().filter(code=code).first()
    if event is None:
        record = EventDeletionRecord.objects.filter(code=code).first()
        if (
            record is not None
            and record.organizer_id == organizer.pk
            and record.idempotency_key == idempotency_key
            and record.request_fingerprint == request_fingerprint
        ):
            return EventDeleteResult(code=code, idempotent=True)
        raise EventManagementError("Event not found", status_code=404)
    if event.organizer_id != organizer.pk:
        raise EventManagementError(
            "Only the organizer can delete this event",
            status_code=403,
        )
    if confirmation != event.code:
        raise EventManagementError("Type the event code exactly to confirm deletion")
    if event.version != expected_version:
        raise EventManagementError(
            "The event changed in another session. Reload it before deleting.",
            status_code=409,
            event=event,
        )
    if EventDeletionRecord.objects.filter(
        organizer=organizer,
        idempotency_key=idempotency_key,
    ).exists():
        raise EventManagementError(
            "This deletion key was already used for another event.",
            status_code=409,
        )

    jobs = list(event.email_delivery_jobs.select_for_update().all())
    stale_before = timezone.now() - timedelta(minutes=15)
    active_jobs = [
        job
        for job in jobs
        if job.status == EmailDeliveryJob.Status.PROCESSING
        and job.locked_at is not None
        and job.locked_at > stale_before
    ]
    if active_jobs:
        raise EventManagementError(
            "Email delivery is currently in progress. Try deleting again shortly.",
            status_code=409,
            extra={"retryable": True},
        )

    event_id = event.event_id
    deleted_version = event.version
    EventDeletionRecord.objects.create(
        event_id=event_id,
        code=event.code,
        organizer=organizer,
        idempotency_key=idempotency_key,
        request_fingerprint=request_fingerprint,
        deleted_version=deleted_version,
    )
    EmailMessageLog.objects.filter(
        Q(event=event) | Q(invitation__event=event) | Q(delivery_job__event=event)
    ).delete()
    managed_member_ids = organizer_managed_member_ids(event.participants)
    event.delete()
    delete_organizer_managed_members(managed_member_ids)
    transaction.on_commit(
        lambda: logger.info(
            "event_deleted",
            extra={
                "event_id": str(event_id),
                "event_code": code,
                "organizer_id": str(organizer.pk),
                "deleted_version": deleted_version,
            },
        )
    )
    return EventDeleteResult(code=code, idempotent=False)
