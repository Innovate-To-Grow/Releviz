"""Roster listing and per-participant schedule reads."""

from rest_framework.response import Response

from apps.scheduling.endpoints.common.responses import PrivateAPIView
from apps.scheduling.endpoints.roster.helpers import (
    error_response,
    event_for_organizer,
    page_payload,
    pagination,
)
from apps.scheduling.endpoints.roster_data.overview import latest_delivery_request, roster_overall
from apps.scheduling.endpoints.roster_data.summary import participant_summary, roster_stats
from apps.scheduling.services.results.activity import roster_activity
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.services.roster_queries.filters import apply_roster_filters
from apps.scheduling.services.roster_queries.identity import participant_for_path
from apps.scheduling.services.roster_queries.records import roster_queryset


class RosterView(PrivateAPIView):
    def get(self, request):
        event, error = event_for_organizer(request)
        if error:
            return error
        try:
            page, page_size = pagination(request)
            roster = roster_queryset(event)
            queryset = apply_roster_filters(roster, request.query_params)
        except RosterImportError as exc:
            return error_response(exc)
        # The whole-roster digest the workspace compares against its activity
        # poll. It is read before the page so it can never be newer than what
        # the page shows: a write that lands in between is picked up by the
        # next poll instead of being masked.
        activity = roster_activity(event)
        stats = roster_stats(event, queryset, groups_queryset=roster)
        offset = (page - 1) * page_size
        participants = list(
            queryset.order_by("sort_order", "created_at")[offset : offset + page_size]
        )
        return Response(
            {
                "participants": [participant_summary(item) for item in participants],
                "pagination": page_payload(
                    page=page,
                    page_size=page_size,
                    total=stats["total"],
                ),
                "stats": stats,
                # Whole-roster counts, whatever the filters, for the header
                # summary and the email menu.
                "overall": roster_overall(event, roster),
                "activity": activity,
                "latestDeliveryRequest": latest_delivery_request(event),
                # Whether the organizer answers as a participant themselves.
                "organizerOnRoster": event.participants.filter(
                    member_id=event.organizer_id
                ).exists(),
            }
        )


class RosterParticipantScheduleView(PrivateAPIView):
    def get(self, request, participant_id):
        event, error = event_for_organizer(request)
        if error:
            return error
        participant = participant_for_path(event, participant_id)
        if participant is None:
            return Response({"error": "Participant not found"}, status=404)
        enriched = roster_queryset(event).get(pk=participant.pk)
        return Response(
            {
                "participant": participant_summary(enriched),
                "schedule": {
                    "availabilityInperson": participant.availability_inperson,
                    "availabilityVirtual": participant.availability_virtual,
                    "submitted": participant.submitted,
                    "version": participant.version,
                },
            }
        )
