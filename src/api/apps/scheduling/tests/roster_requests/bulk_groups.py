import uuid

from apps.scheduling.models import Event, Participant


def assert_bulk_group_updates(case):
    ungrouped = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "group": "Unified",
            "updates": {"group": ""},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(ungrouped.status_code, 200)
    filtered = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "filter": {"group": "__ungrouped__"},
            "updates": {"included": True},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(filtered.status_code, 200)
    no_change = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "group": "",
            "updates": {"group": "", "weight": 0.4, "included": True},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(no_change.status_code, 200, no_change.data)
    case.assertEqual(no_change.data["updatedCount"], 0)

    for filter_data, message in [
        ({}, "explicit all=true"),
        ({"unknown": "value"}, "Unknown participant filter"),
        ({"all": False}, "filter.all must be true"),
    ]:
        with case.subTest(filter_data=filter_data):
            unsafe = case.client.patch(
                f"/events/roster/bulk?code={case.event.code}",
                {
                    "filter": filter_data,
                    "updates": {"group": "Unsafe"},
                    "idempotencyKey": str(uuid.uuid4()),
                },
                format="json",
            )
            case.assertEqual(unsafe.status_code, 400, unsafe.data)
            case.assertIn(message, unsafe.data["error"])
    all_selected = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "filter": {"all": True},
            "updates": {"group": "Everyone"},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(all_selected.status_code, 200, all_selected.data)
    case.assertEqual(all_selected.data["matchedCount"], 2)
    case.assertEqual(all_selected.data["updatedCount"], 2)
    # Every earlier cell left its group behind as a row.
    case.assertEqual(
        list(case.event.participant_groups.values_list("name", flat=True)),
        ["A", "Everyone", "Unified"],
    )

    # add/remove adjust the current memberships (unknown removals are
    # ignored, lookups are case-insensitive) and allGroups sets the flag;
    # a membership-only edit never dirties the results.
    adjusted = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "filter": {"all": True},
            "updates": {
                "addGroups": ["Extra", " everyone "],
                "removeGroups": ["missing", " EVERYONE "],
                "allGroups": "yes",
            },
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(adjusted.status_code, 200, adjusted.data)
    case.assertEqual(adjusted.data["updatedCount"], 2)
    case.assertEqual(adjusted.data["resultsRevision"], all_selected.data["resultsRevision"])
    case.assertFalse(adjusted.data["idempotent"])
    for participant in Participant.objects.filter(event=case.event):
        case.assertTrue(participant.all_groups)
        case.assertEqual(list(participant.groups.values_list("name", flat=True)), ["Extra"])
    case.assertEqual(
        list(case.event.participant_groups.values_list("name", flat=True)),
        ["A", "Everyone", "Extra", "Unified"],
    )
    # A cell replaces both the memberships and the flag; an explicit
    # allGroups wins over the cell's token.
    replaced = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "group": "Extra",
            "updates": {"groupName": "ALL; Unified", "allGroups": False},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(replaced.status_code, 200, replaced.data)
    case.assertEqual(replaced.data["matchedCount"], 2)
    case.assertEqual(replaced.data["updatedCount"], 2)
    for participant in Participant.objects.filter(event=case.event):
        case.assertFalse(participant.all_groups)
        case.assertEqual(list(participant.groups.values_list("name", flat=True)), ["Unified"])
    # Repeating the same memberships changes nobody.
    repeated = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "group": "Unified",
            "updates": {"addGroups": ["unified"], "removeGroups": ["Extra"]},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(repeated.status_code, 200, repeated.data)
    case.assertEqual(repeated.data["updatedCount"], 0)

    case.event.status = Event.Status.ARCHIVED
    case.event.save(update_fields=["status", "updated_at"])
    blocked = case.client.patch(
        f"/events/roster/bulk?code={case.event.code}",
        {
            "group": "",
            "updates": {"included": True},
            "idempotencyKey": str(uuid.uuid4()),
        },
        format="json",
    )
    case.assertEqual(blocked.status_code, 409)
