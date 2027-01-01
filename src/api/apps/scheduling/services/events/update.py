from django.db import transaction
from django.utils import timezone

from apps.scheduling.models import Event, EventInvitation, FinalMeeting, Participant
from apps.scheduling.services.event_settings.configuration import parse_event_configuration
from apps.scheduling.services.event_settings.fields import (
    CONFIGURATION_FIELDS,
    GEOMETRY_FIELDS,
    RESULT_FIELDS,
)
from apps.scheduling.services.events.mutations import _require_expected_version
from apps.scheduling.services.events.types import EventManagementError
from apps.scheduling.services.results.state import ensure_result_snapshot
from apps.scheduling.services.slots.availability import default_availability

from .lifecycle import event_configuration_write_error
from .types import EventUpdateResult


def _changed_configuration_fields(event, configuration) -> list[str]:
    return [
        field for field in CONFIGURATION_FIELDS if getattr(event, field) != configuration[field]
    ]


def _reseed_untouched_participants(event, previous_default) -> int:
    """Move participants who never painted from the old starting schedule to the new one.

    Only participants who never saved a draft or submitted, and whose arrays still equal
    the previous default, are touched. A saved response that merely equals the default is
    a deliberate answer (all busy means "nothing works"), so it keeps its schedule.
    """
    replacement = default_availability(event)
    current_time = timezone.now()
    untouched = [
        participant
        for participant in event.participants.select_for_update().filter(
            submitted=False,
            first_draft_saved_at__isnull=True,
            first_submitted_at__isnull=True,
        )
        if participant.availability_inperson == previous_default
        and participant.availability_virtual == previous_default
    ]
    for participant in untouched:
        participant.availability_inperson = list(replacement)
        participant.availability_virtual = list(replacement)
        participant.version += 1
        participant.updated_at = current_time
    Participant.objects.bulk_update(
        untouched,
        ["availability_inperson", "availability_virtual", "version", "updated_at"],
    )
    return len(untouched)


def _has_answer_to_lose(participant, starting_schedule) -> bool:
    """Whether a reset would throw away something this participant entered.

    A submitted response always counts, even one equal to the starting schedule (all busy is
    a deliberate answer). Otherwise only a schedule that differs from the starting one counts:
    the reset would put the same thing back.
    """
    return (
        participant.submitted
        or participant.availability_inperson != starting_schedule
        or participant.availability_virtual != starting_schedule
    )


@transaction.atomic
def update_event(*, organizer, code, data) -> EventUpdateResult:
    event = Event.objects.select_for_update().filter(code=code).first()
    if event is None:
        raise EventManagementError("Event not found", status_code=404)
    if event.organizer_id != organizer.pk:
        raise EventManagementError(
            "Only the organizer can edit this event",
            status_code=403,
        )

    expected_version = _require_expected_version(data)
    reset_responses = data.get("resetResponses", False)
    if not isinstance(reset_responses, bool):
        raise EventManagementError("resetResponses must be a boolean")
    configuration = parse_event_configuration(data, existing=event)
    changed_fields = _changed_configuration_fields(event, configuration)

    if event.version != expected_version:
        if not changed_fields:
            return EventUpdateResult(event=event, responses_reset=0, idempotent=True)
        raise EventManagementError(
            "The event changed in another session. Reload it and review your edits.",
            status_code=409,
            event=event,
        )
    if not changed_fields:
        return EventUpdateResult(event=event, responses_reset=0, idempotent=True)

    write_error = event_configuration_write_error(event)
    if write_error:
        raise EventManagementError(write_error)
    if FinalMeeting.objects.filter(event=event, active=True).exists():
        raise EventManagementError(
            "Reopen the event before editing settings for a confirmed meeting."
        )
    if (
        "response_deadline" in changed_fields
        and event.status == Event.Status.ACTIVE
        and configuration["response_deadline"] is not None
        and timezone.now() >= configuration["response_deadline"]
    ):
        raise EventManagementError("An active event must have a future response deadline")

    geometry_changed = bool(GEOMETRY_FIELDS.intersection(changed_fields))
    participants = list(event.participants.select_for_update().all()) if geometry_changed else []
    if participants and not reset_responses:
        # Everyone is re-seeded for the new geometry below, but only people who entered
        # something need the organizer's confirmation first.
        starting_schedule = default_availability(event)
        answered = sum(_has_answer_to_lose(person, starting_schedule) for person in participants)
        if answered:
            raise EventManagementError(
                "These schedule changes would invalidate saved availability. "
                "Confirm that participant responses may be reset.",
                status_code=409,
                event=event,
                extra={
                    "requiresResponseReset": True,
                    "participantCount": answered,
                },
            )
    # A geometry change already re-seeds everyone below, so only a standalone flip of the
    # starting schedule needs the old default captured before the event is updated.
    previous_default = (
        default_availability(event)
        if "starting_availability" in changed_fields and not geometry_changed
        else None
    )

    for field in changed_fields:
        setattr(event, field, configuration[field])
    event.version += 1
    update_fields = [*changed_fields, "version", "updated_at"]
    if RESULT_FIELDS.intersection(changed_fields):
        event.results_revision += 1
        update_fields.append("results_revision")
    event.save(update_fields=update_fields)
    if RESULT_FIELDS.intersection(changed_fields):
        ensure_result_snapshot(event)

    responses_reset = 0
    if participants:
        current_time = timezone.now()
        replacement = default_availability(event)
        for participant in participants:
            participant.availability_inperson = list(replacement)
            participant.availability_virtual = list(replacement)
            participant.submitted = False
            participant.version += 1
            participant.updated_at = current_time
        Participant.objects.bulk_update(
            participants,
            [
                "availability_inperson",
                "availability_virtual",
                "submitted",
                "version",
                "updated_at",
            ],
        )
        EventInvitation.objects.filter(
            event=event,
            status=EventInvitation.Status.SUBMITTED,
        ).update(
            status=EventInvitation.Status.JOINED,
            updated_at=current_time,
        )
        responses_reset = len(participants)
    elif previous_default is not None:
        _reseed_untouched_participants(event, previous_default)

    return EventUpdateResult(
        event=event,
        responses_reset=responses_reset,
        idempotent=False,
    )
