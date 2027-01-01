from django.utils import timezone

from apps.scheduling.endpoints.common.responses import record_schedule_edit
from apps.scheduling.models import ScheduleEditRecord
from apps.scheduling.services.invitations import (
    mark_invitation_for_member,
    mark_invitation_response_withdrawn,
)
from apps.scheduling.services.results import request_event_results_recompute


def _edits_draft(updates):
    return (
        "availability_inperson" in updates
        or "availability_virtual" in updates
        or updates.get("submitted") is False
    )


def track_unchanged_response(event, participant, updates, access):
    if not access.edits_response:
        return
    if participant.submitted and updates.get("submitted"):
        mark_invitation_for_member(
            event=event,
            member=participant.member,
            submitted=True,
            accept=not access.organizer_can_edit_response,
        )
    elif not participant.submitted and _edits_draft(updates):
        mark_invitation_for_member(
            event=event,
            member=participant.member,
            draft_saved=True,
            accept=not access.organizer_can_edit_response,
        )


def fill_missing_timestamps(participant, updates):
    timestamp_fields = []
    now = timezone.now()
    if participant.submitted and participant.first_submitted_at is None:
        participant.first_submitted_at = now
        participant.last_submitted_at = now
        timestamp_fields.extend(["first_submitted_at", "last_submitted_at"])
    elif (
        not participant.submitted
        and participant.first_draft_saved_at is None
        and _edits_draft(updates)
    ):
        participant.first_draft_saved_at = now
        timestamp_fields.append("first_draft_saved_at")
    if timestamp_fields:
        participant.save(update_fields=[*timestamp_fields, "updated_at"])


def save_changes(request, event, participant, updates, access):
    was_submitted = participant.submitted
    for key, value in updates.items():
        setattr(participant, key, value)
    timestamp_fields = []
    now = timezone.now()
    if participant.submitted:
        if participant.first_submitted_at is None:
            participant.first_submitted_at = now
            timestamp_fields.append("first_submitted_at")
        participant.last_submitted_at = now
        timestamp_fields.append("last_submitted_at")
    elif participant.first_draft_saved_at is None and _edits_draft(updates):
        participant.first_draft_saved_at = now
        timestamp_fields.append("first_draft_saved_at")
    participant.version += 1
    participant.save(update_fields=[*updates.keys(), *timestamp_fields, "version", "updated_at"])
    if updates.get("submitted"):
        mark_invitation_for_member(
            event=event,
            member=participant.member,
            submitted=True,
            accept=not access.organizer_can_edit_response,
        )
    elif not participant.submitted and _edits_draft(updates):
        if was_submitted:
            mark_invitation_response_withdrawn(event=event, member=participant.member)
        else:
            mark_invitation_for_member(
                event=event,
                member=participant.member,
                draft_saved=True,
                accept=not access.organizer_can_edit_response,
            )
    if access.organizer_can_edit_response and access.versioned:
        access.log_organizer_edit(event, participant, request)
    if access.edits_response:
        record_schedule_edit(
            event=event,
            participant=participant,
            actor=request.user,
            source=(
                ScheduleEditRecord.Source.ORGANIZER
                if access.organizer_can_edit_response
                else ScheduleEditRecord.Source.SELF
            ),
            was_submitted=was_submitted,
        )
        request_event_results_recompute(event)
