import logging
from dataclasses import dataclass

from django.utils import timezone
from rest_framework.response import Response

from apps.scheduling.endpoints.common.responses import (
    organizer_participant_payload,
    organizer_response_write_error,
    private_response,
)
from apps.scheduling.models import EventInvitation, ScheduleEditRecord
from apps.scheduling.payloads import api_participant
from apps.scheduling.permissions import organizer_may_edit_response
from apps.scheduling.services.events import response_write_error

security_logger = logging.getLogger("releviz.security")

OWNED_RESPONSE_ERROR = (
    "This participant now manages their own response, so the organizer can no longer change it."
)


def _unclaimed_row_has_self_evidence(participant) -> bool:
    """Fallback for a full-account row that should already be claimed.

    Catches rows the previous release touched during a rolling deploy (it wrote
    SELF edit records and accepted invitations, but no claim) and any future
    path that forgets to claim: a participant-authored edit, an accepted linked
    invitation, or no organizer invitation at all (the person joined on their
    own; every organizer add/import links one).
    """
    linked = EventInvitation.objects.filter(
        event_id=participant.event_id, member_id=participant.member_id
    )
    return (
        ScheduleEditRecord.objects.filter(
            participant_id=participant.pk, source=ScheduleEditRecord.Source.SELF
        ).exists()
        or linked.filter(accepted_at__isnull=False).exists()
        or not linked.exists()
    )


@dataclass(frozen=True)
class EditAccess:
    is_organizer: bool
    is_self: bool
    organizer_can_edit_response: bool
    edits_response: bool
    renames: bool

    @property
    def versioned(self):
        return self.edits_response or self.renames

    def payload(self, event, participant):
        if self.is_organizer:
            return organizer_participant_payload(participant, event)
        return api_participant(participant)

    def log_organizer_edit(self, event, participant, request):
        security_logger.info(
            "organizer_participant_response_updated",
            extra={
                "event_id": str(event.pk),
                "organizer_id": str(request.user.pk),
                "member_id": str(participant.member_id),
                "account_access": participant.member.access_level,
                "participant_version": participant.version,
                "submitted": participant.submitted,
            },
        )


def resolve_access(request, event, participant):
    """Resolve the editor while the participant row is locked. A recovered claim survives a denial."""
    is_organizer = event.organizer_id == request.user.pk
    is_self = participant.member_id == request.user.pk
    access_level = participant.member.access_level
    is_temporary = access_level == "temporary"
    organizer_can_edit_response = (
        is_organizer and not is_self and organizer_may_edit_response(participant)
    )
    response_fields = {"availabilityInperson", "availabilityVirtual", "submitted"}
    is_response_mutation = any(field in request.data for field in response_fields)
    is_name_mutation = "name" in request.data
    is_versioned_mutation = is_response_mutation or is_name_mutation

    if (
        organizer_can_edit_response
        and is_versioned_mutation
        and not is_temporary
        and not participant.organizer_managed
        and _unclaimed_row_has_self_evidence(participant)
    ):
        participant.response_claimed_at = timezone.now()
        participant.save(update_fields=["response_claimed_at", "updated_at"])
        organizer_can_edit_response = False

    if is_organizer and not is_self and is_versioned_mutation and not organizer_can_edit_response:
        security_logger.warning(
            "organizer_participant_edit_denied",
            extra={
                "event_id": str(event.pk),
                "organizer_id": str(request.user.pk),
                "member_id": str(participant.member_id),
                "account_access": access_level,
                "denial_reason": "participant_owns_response",
            },
        )
    return EditAccess(
        is_organizer, is_self, organizer_can_edit_response, is_response_mutation, is_name_mutation
    )


def denial_response(request, event, participant, access):
    if access.edits_response and not (access.is_self or access.organizer_can_edit_response):
        return _forbidden(
            access, event, participant, "Only participants can change their own availability"
        )
    if access.renames and not access.organizer_can_edit_response:
        return _forbidden(
            access, event, participant, "Only the organizer can rename a temporary participant"
        )
    is_roster_metadata_mutation = any(field in request.data for field in ("groupName", "sortOrder"))
    if not access.is_organizer and not access.is_self:
        return Response(
            {
                "error": "You do not have permission to update this participant",
                "errorCode": "participant_update_forbidden",
            },
            status=403,
        )
    if access.is_organizer and is_roster_metadata_mutation:
        write_error = organizer_response_write_error(event)
        if write_error:
            return Response(
                {
                    "error": write_error,
                    "errorCode": "participant_roster_locked",
                },
                status=409,
            )
    if "email" in request.data or "contactEmail" in request.data:
        return Response(
            {
                "error": "Participant email cannot be changed.",
                "errorCode": "participant_email_immutable",
            },
            status=400,
        )
    if access.versioned:
        write_error = (
            organizer_response_write_error(event)
            if access.organizer_can_edit_response
            else response_write_error(event)
        )
        if write_error:
            return Response(
                {
                    "error": write_error,
                    "errorCode": "participant_response_locked",
                },
                status=409,
            )
    # A zero weight only affects results. Hidden participants cannot edit responses.
    if access.edits_response and participant.hidden:
        return Response(
            {
                "error": "Excluded participants cannot change availability",
                "errorCode": "participant_excluded",
            },
            status=403,
        )
    return None


def _forbidden(access, event, participant, message):
    if access.is_organizer:
        return private_response(
            {
                "error": OWNED_RESPONSE_ERROR,
                "errorCode": "organizer_edit_participant_owned",
                "participant": access.payload(event, participant),
            },
            status=403,
        )
    return Response({"error": message, "errorCode": "participant_update_forbidden"}, status=403)
