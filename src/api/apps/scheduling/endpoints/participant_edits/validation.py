from rest_framework.response import Response

from apps.scheduling.services.roster_groups import parse_group_cell
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.services.slots.availability import availability_updates


def parse_changes(request, event, access):
    updates, error = availability_updates(request.data, event)
    if error:
        return Response({"error": error}, status=400)

    if access.renames:
        name = str(request.data.get("name") or "").strip()
        if not name:
            return Response({"error": "Name is required"}, status=400)
        if len(name) > 100:
            return Response({"error": "Name too long (max 100)"}, status=400)
        updates["participant_name"] = name

    if "submitted" in request.data:
        submitted = request.data["submitted"]
        if submitted not in {0, 1}:
            return Response({"error": "submitted must be a boolean"}, status=400)
        updates["submitted"] = bool(submitted)

    # Memberships live in a many-to-many table, so the parsed cell is kept
    # apart from ``updates`` (which only ever holds Participant columns).
    group_cell = None
    if "groupName" in request.data:
        if not access.is_organizer:
            return Response(
                {
                    "error": "Only the organizer can update participant groups",
                    "errorCode": "participant_update_forbidden",
                },
                status=403,
            )
        try:
            group_cell = parse_group_cell(request.data.get("groupName"))
        except RosterImportError as exc:
            return Response({"error": str(exc)}, status=400)

    if "sortOrder" in request.data:
        if not access.is_organizer:
            return Response(
                {
                    "error": "Only the organizer can reorder participants",
                    "errorCode": "participant_update_forbidden",
                },
                status=403,
            )
        try:
            updates["sort_order"] = (
                int(request.data["sortOrder"]) if request.data["sortOrder"] is not None else None
            )
        except (TypeError, ValueError):
            return Response({"error": "sortOrder must be an integer or null"}, status=400)
    return updates, group_cell
