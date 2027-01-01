from django.conf import settings
from django.db import transaction

from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.services.events.lifecycle import response_write_error
from apps.scheduling.services.invitation_delivery.jobs import (
    _enqueue_invitation_job,
    _request_result,
    security_logger,
)
from apps.scheduling.services.invitations.addresses import resolve_invited_member
from apps.scheduling.services.invitations.errors import EventEmailRequestError
from apps.scheduling.services.messages.fingerprints import payload_fingerprint


@transaction.atomic
def upsert_and_send_invitations(
    *,
    event: Event,
    emails: list[str],
    invited_by,
    idempotency_key,
    message: str = "",
    hydrate_result: bool = True,
    request_fingerprint: str | None = None,
    keep_existing_message: bool = False,
) -> dict:
    event = Event.objects.select_for_update().get(pk=event.pk)
    if event.organizer_id != invited_by.pk:
        raise EventEmailRequestError(
            "Only the organizer can manage invitations.",
            status_code=403,
        )
    write_error = response_write_error(event)
    if write_error:
        raise EventEmailRequestError(write_error, status_code=409)

    fingerprint = request_fingerprint or payload_fingerprint(
        {
            "emails": sorted(emails),
            "message": message,
        }
    )
    previous_query = EmailDeliveryRequest.objects.filter(
        event=event,
        operation=EmailDeliveryRequest.Operation.INVITATION,
        idempotency_key=idempotency_key,
    )
    if hydrate_result:
        previous_query = previous_query.prefetch_related("jobs__invitation")
    previous = previous_query.first()
    if previous is not None:
        if previous.request_fingerprint != fingerprint:
            security_logger.warning(
                "event_email_idempotency_conflict",
                extra={
                    "event_id": str(event.pk),
                    "operation": EmailDeliveryRequest.Operation.INVITATION,
                    "requested_by": str(invited_by.pk),
                },
            )
            raise EventEmailRequestError(
                "This idempotency key was already used with different invitation details.",
                status_code=409,
            )
        return _request_result(
            previous,
            event=event,
            idempotent=True,
            hydrate=hydrate_result,
        )

    existing_emails = set(event.invitations.values_list("email", flat=True))
    new_recipient_count = len(set(emails) - existing_emails)
    maximum = settings.INVITATION_MAX_EVENT_RECIPIENTS
    if len(existing_emails) + new_recipient_count > maximum:
        raise EventEmailRequestError(
            f"An event can have at most {maximum} invitation recipients.",
        )

    resolved_members = {email: resolve_invited_member(email) for email in emails}
    temporary_member_ids = {
        member.pk
        for member in resolved_members.values()
        if member is not None and getattr(member, "access_level", "full") == "temporary"
    }
    participant_member_ids = set(
        Participant.objects.filter(
            event=event,
            member_id__in=temporary_member_ids,
        ).values_list("member_id", flat=True)
    )
    for email, member in resolved_members.items():
        if member is not None and member.pk in temporary_member_ids - participant_member_ids:
            raise EventEmailRequestError(
                (
                    f"Temporary participant {email} must be added with Create person "
                    "before sending an access link."
                ),
                status_code=409,
            )

    existing_invitations = {
        invitation.email: invitation
        for invitation in EventInvitation.objects.select_related("member").filter(
            event=event,
            email__in=emails,
            member__isnull=False,
        )
    }
    existing_invitation_member_ids = {
        invitation.member_id for invitation in existing_invitations.values()
    }
    participant_member_ids.update(
        Participant.objects.filter(
            event=event,
            member_id__in=existing_invitation_member_ids,
        ).values_list("member_id", flat=True)
    )

    jobs = []
    created_job_count = 0
    for email in emails:
        member = resolved_members[email]
        existing_invitation = existing_invitations.get(email)
        if (
            member is None
            and existing_invitation is not None
            and existing_invitation.member_id in participant_member_ids
        ):
            member = existing_invitation.member
        defaults = {"member": member, "invited_by": invited_by}
        if not keep_existing_message:
            defaults["custom_message"] = message
        invitation, _ = EventInvitation.objects.update_or_create(
            event=event,
            email=email,
            defaults=defaults,
        )
        job, created = _enqueue_invitation_job(
            invitation,
            request_key=str(idempotency_key),
        )
        jobs.append(job)
        created_job_count += int(created)

    request_record = EmailDeliveryRequest.objects.create(
        event=event,
        requested_by=invited_by,
        operation=EmailDeliveryRequest.Operation.INVITATION,
        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
        recipient_count=len(jobs),
        created_job_count=created_job_count,
    )
    request_record.jobs.add(*jobs)
    security_logger.info(
        "event_email_request_created",
        extra={
            "event_id": str(event.pk),
            "operation": EmailDeliveryRequest.Operation.INVITATION,
            "requested_by": str(invited_by.pk),
            "recipient_count": len(jobs),
            "created_job_count": created_job_count,
        },
    )
    return _request_result(
        request_record,
        event=event,
        idempotent=False,
        hydrate=hydrate_result,
    )
