"""Edit a single roster participant."""

from django.db import transaction
from rest_framework.response import Response

from apps.scheduling.endpoints.common.responses import PrivateAPIView
from apps.scheduling.endpoints.roster.helpers import (
    error_response,
    event_for_organizer,
    mark_results_dirty,
    parse_weight,
    roster_write_error,
)
from apps.scheduling.endpoints.roster_data.summary import group_stats, participant_summary
from apps.scheduling.endpoints.roster_edits.groups import GROUP_KEYS, _requested_groups
from apps.scheduling.models import Weight
from apps.scheduling.services.invitations import ManagedParticipantError, normalize_phone
from apps.scheduling.services.roster.people import change_participant_email, remove_participant
from apps.scheduling.services.roster_groups import set_participant_groups
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.services.roster_queries.filters import boolean_query
from apps.scheduling.services.roster_queries.identity import participant_for_path
from apps.scheduling.services.roster_queries.records import roster_queryset


class RosterParticipantView(PrivateAPIView):
    def patch(self, request, participant_id):
        try:
            with transaction.atomic():
                event, error = event_for_organizer(request, lock=True)
                if error:
                    return error
                write_error = roster_write_error(event)
                if write_error:
                    return write_error
                participant = participant_for_path(event, participant_id, lock=True)
                if participant is None:
                    return Response({"error": "Participant not found"}, status=404)
                expected_version = request.data.get("expectedVersion")
                if isinstance(expected_version, bool) or not isinstance(expected_version, int):
                    return Response({"error": "expectedVersion is required"}, status=428)
                if participant.version != expected_version:
                    enriched = roster_queryset(event).get(pk=participant.pk)
                    return Response(
                        {
                            "error": "The participant changed in another session.",
                            "participant": participant_summary(enriched),
                        },
                        status=409,
                    )

                # Validate every field before the first write.
                changed = False
                if "name" in request.data:
                    name = str(request.data.get("name") or "").strip()
                    if not name:
                        raise RosterImportError("name is required.")
                    if len(name) > 100:
                        raise RosterImportError("name is too long (max 100).")
                    if participant.participant_name != name:
                        participant.participant_name = name
                        changed = True
                groups_supplied = any(key in request.data for key in GROUP_KEYS)
                if groups_supplied:
                    all_groups, group_names = _requested_groups(event, request.data, participant)
                if "phone" in request.data:
                    try:
                        phone = normalize_phone(request.data.get("phone"))
                    except ManagedParticipantError as exc:
                        raise RosterImportError(str(exc)) from exc
                    if participant.contact_phone != phone:
                        participant.contact_phone = phone
                        changed = True

                weight = (
                    Weight.objects.select_for_update()
                    .filter(
                        event=event,
                        participant=participant,
                    )
                    .first()
                )
                weight_changed = False
                if "weight" in request.data or "included" in request.data:
                    if weight is None:
                        weight = Weight(event=event, participant=participant)
                    new_weight = (
                        parse_weight(request.data.get("weight"))
                        if "weight" in request.data
                        else float(weight.weight)
                    )
                    new_included = (
                        boolean_query(request.data.get("included"), "included")
                        if "included" in request.data
                        else bool(weight.included)
                    )
                    weight_changed = (
                        weight.pk is None
                        or float(weight.weight) != new_weight
                        or weight.included != new_included
                    )

                # The address moves the row to another account, so it is the
                # first write, after every other field has been validated.
                email_changed = "email" in request.data and change_participant_email(
                    event=event,
                    participant=participant,
                    organizer=request.user,
                    email=request.data.get("email"),
                )
                if groups_supplied:
                    # Persists ``all_groups`` and the memberships itself.
                    changed |= set_participant_groups(
                        participant=participant,
                        all_groups=all_groups,
                        names=group_names,
                    )
                if weight_changed:
                    weight.weight = new_weight
                    weight.included = new_included
                    weight.save()

                if changed or weight_changed:
                    participant.version += 1
                    participant.save(
                        update_fields=[
                            "participant_name",
                            "contact_phone",
                            "version",
                            "updated_at",
                        ]
                    )
                # Results never read groups, so only a weight edit or a move to
                # another account dirties them.
                revision = (
                    mark_results_dirty(event)
                    if weight_changed or email_changed
                    else event.results_revision
                )
                enriched = roster_queryset(event).get(pk=participant.pk)
        except RosterImportError as exc:
            return error_response(exc)
        return Response(
            {
                "participant": participant_summary(enriched),
                "resultsRevision": revision,
                # A weight or group edit changes what the groups share.
                "groups": group_stats(event, roster_queryset(event)),
            }
        )

    def delete(self, request, participant_id):
        try:
            with transaction.atomic():
                event, error = event_for_organizer(request, lock=True)
                if error:
                    return error
                write_error = roster_write_error(event)
                if write_error:
                    return write_error
                participant = participant_for_path(event, participant_id, lock=True)
                if participant is None:
                    return Response({"error": "Participant not found"}, status=404)
                remove_participant(event=event, participant=participant)
                revision = mark_results_dirty(event)
        except RosterImportError as exc:
            return error_response(exc)
        return Response(
            {
                "deleted": True,
                "resultsRevision": revision,
                "groups": group_stats(event, roster_queryset(event)),
            }
        )
