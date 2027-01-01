from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.models import Event, FinalMeeting


def _calendar_job_sequence(job: EmailDeliveryJob, *, prefix: str, event: Event) -> int | None:
    parts = job.idempotency_key.split(":")
    if len(parts) != 4 or parts[0] != prefix or parts[1] != str(event.event_id):
        return None
    try:
        return int(parts[2])
    except ValueError:
        return None


def _retryable_job_ids(
    *,
    event: Event,
    delivery_request: EmailDeliveryRequest,
    jobs: list[EmailDeliveryJob],
    lock: bool,
) -> tuple[list, list]:
    """Which of ``jobs`` a retry sends again and which it cancels as no longer current.

    The one rule for a retry and its preview; only a retry locks the meeting.
    """

    eligible = []
    obsolete = []
    operation = delivery_request.operation
    if operation in {
        EmailDeliveryRequest.Operation.INVITATION,
        EmailDeliveryRequest.Operation.REMINDER,
    }:
        active_member_ids = set(
            event.participants.filter(hidden=False).values_list("member_id", flat=True)
        )
        expected_type = (
            EmailMessageLog.MessageType.INVITATION
            if operation == EmailDeliveryRequest.Operation.INVITATION
            else EmailMessageLog.MessageType.REMINDER
        )
        for job in jobs:
            invitation = job.invitation
            is_current = bool(
                event.status == Event.Status.ACTIVE
                and job.message_type == expected_type
                and invitation is not None
                and invitation.event_id == event.pk
                and invitation.member_id in active_member_ids
            )
            (eligible if is_current else obsolete).append(job.pk)
        return eligible, obsolete

    meetings = FinalMeeting.objects.filter(event=event)
    meeting = (meetings.select_for_update() if lock else meetings).first()
    if operation == EmailDeliveryRequest.Operation.FINAL_CONFIRMATION:
        expected_type = EmailMessageLog.MessageType.FINAL_CONFIRMATION
        prefix = "final-confirmation"
        meeting_is_current = bool(meeting is not None and meeting.active)
    else:
        expected_type = EmailMessageLog.MessageType.FINAL_CANCELLATION
        prefix = "final-cancellation"
        meeting_is_current = bool(meeting is not None and not meeting.active)
    for job in jobs:
        sequence = _calendar_job_sequence(job, prefix=prefix, event=event)
        is_current = bool(
            meeting_is_current
            and job.message_type == expected_type
            and sequence == meeting.calendar_sequence
        )
        (eligible if is_current else obsolete).append(job.pk)
    return eligible, obsolete
