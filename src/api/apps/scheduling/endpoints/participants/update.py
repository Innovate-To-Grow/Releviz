"""Update or hide a single participant's response and roster metadata."""

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.scheduling.endpoints.common.responses import private_response
from apps.scheduling.endpoints.participant_edits.access import denial_response, resolve_access
from apps.scheduling.endpoints.participant_edits.responses import (
    fill_missing_timestamps,
    save_changes,
    track_unchanged_response,
)
from apps.scheduling.endpoints.participant_edits.validation import parse_changes
from apps.scheduling.models import Event, Participant
from apps.scheduling.services.events import response_write_error
from apps.scheduling.services.invitations import mark_invitation_for_member
from apps.scheduling.services.results import request_event_results_recompute
from apps.scheduling.services.roster_groups import memberships_differ, set_participant_groups


class ParticipantUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_event_participant(self, request, *, lock_event=False):
        code = request.query_params.get("code", "")
        participant_id = request.query_params.get("participantId", "")
        if not code or not participant_id:
            return (
                None,
                None,
                Response({"error": "code and participantId are required"}, status=400),
            )
        event = Event.objects.filter(code=code).first()
        if event is None:
            return None, None, Response({"error": "Event not found"}, status=404)
        participant = event.participants.filter(member_id=participant_id).first()
        if participant is None:
            return event, None, Response({"error": "Participant not found"}, status=404)
        # Serialize with account upgrades and schedule reconfiguration through
        # the participation row, while avoiding the shared Event row hot spot.
        # Group edits are the exception: they take the Event lock first, in
        # the same event-then-participant order as every other roster writer.
        if lock_event:
            Event.objects.select_for_update().get(pk=event.pk)
        participant = Participant.objects.select_for_update(of=("self",)).get(pk=participant.pk)
        event = Event.objects.get(pk=participant.event_id)
        member = get_user_model().objects.get(pk=participant.member_id)
        participant.event = event
        participant.member = member
        return event, participant, None

    @transaction.atomic
    def put(self, request):
        event, participant, error = self._get_event_participant(
            request, lock_event="groupName" in request.data
        )
        if error:
            return error
        access = resolve_access(request, event, participant)
        denial = denial_response(request, event, participant, access)
        if denial is not None:
            return denial
        parsed = parse_changes(request, event, access)
        if isinstance(parsed, Response):
            return parsed
        updates, group_cell = parsed

        def current_response():
            return private_response({"participant": access.payload(event, participant)})

        if not updates and group_cell is None:
            return current_response()
        groups_dirty = group_cell is not None and memberships_differ(
            participant=participant, all_groups=group_cell[0], names=group_cell[1]
        )

        def values_match():
            if groups_dirty:
                return False
            for key, value in updates.items():
                current = getattr(participant, key)
                if current != value:
                    return False
            return True

        if access.versioned:
            expected_version = request.data.get("expectedVersion")
            if isinstance(expected_version, bool) or not isinstance(expected_version, int):
                return Response(
                    {
                        "error": "expectedVersion is required",
                        "errorCode": "participant_version_required",
                    },
                    status=428,
                )
            if access.is_self and access.edits_response and participant.response_claimed_at is None:
                # The person answered (or tried to) for themselves: from now on only
                # they can change this response. Committed even when the version
                # check below returns 409 or finds nothing to change.
                participant.response_claimed_at = timezone.now()
                participant.save(update_fields=["response_claimed_at", "updated_at"])
                mark_invitation_for_member(event=event, member=participant.member)
            if participant.version != expected_version:
                if values_match():
                    track_unchanged_response(event, participant, updates, access)
                    return current_response()
                return private_response(
                    {
                        "error": (
                            "Your availability changed in another session. "
                            "Refresh before saving again."
                        ),
                        "errorCode": "participant_version_conflict",
                        "participant": access.payload(event, participant),
                    },
                    status=409,
                )

        # Every 4xx exit is behind us, so the membership write is safe inside
        # this atomic request; a change bumps the version like a rename does.
        if groups_dirty:
            set_participant_groups(
                participant=participant, all_groups=group_cell[0], names=group_cell[1]
            )

        if values_match():
            track_unchanged_response(event, participant, updates, access)
            fill_missing_timestamps(participant, updates)
            return current_response()

        save_changes(request, event, participant, updates, access)
        return current_response()

    @transaction.atomic
    def delete(self, request):
        event, participant, error = self._get_event_participant(request)
        if error:
            return error
        if event.organizer_id != request.user.pk:
            return Response({"error": "Only the organizer can hide participants"}, status=403)
        write_error = response_write_error(event)
        if write_error:
            return Response({"error": write_error}, status=409)
        participant.hidden = True
        participant.version += 1
        participant.save(update_fields=["hidden", "version", "updated_at"])
        request_event_results_recompute(event)
        return Response({"success": True})
