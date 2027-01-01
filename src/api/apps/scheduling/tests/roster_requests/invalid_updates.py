import uuid

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, Weight


def assert_invalid_participant_updates(case, ada):
    missing = uuid.uuid4()
    case.assertEqual(
        case.client.get(f"/events/roster/{missing}/schedule?code={case.event.code}").status_code,
        404,
    )
    case.assertEqual(
        case.client.get(
            f"/events/roster/not-an-identity/schedule?code={case.event.code}"
        ).status_code,
        404,
    )
    case.assertEqual(
        case.client.patch(
            f"/events/roster/{missing}?code={case.event.code}",
            {"expectedVersion": 1},
            format="json",
        ).status_code,
        404,
    )
    case.assertEqual(
        case.client.patch(
            f"/events/roster/{ada.pk}?code={case.event.code}", {}, format="json"
        ).status_code,
        428,
    )

    for payload, message in [
        ({"expectedVersion": ada.version, "name": ""}, "name is required."),
        ({"expectedVersion": ada.version, "name": "x" * 101}, "name is too long (max 100)."),
        ({"expectedVersion": ada.version, "group": "x" * 101}, "group is too long (max 100)."),
        (
            {"expectedVersion": ada.version, "groups": "Faculty"},
            "groups must be an array of group names.",
        ),
        (
            {"expectedVersion": ada.version, "groups": [1]},
            "groups must be an array of group names.",
        ),
        ({"expectedVersion": ada.version, "groups": [" "]}, "Group name is required."),
        (
            {"expectedVersion": ada.version, "groups": ["all"]},
            "ALL is reserved for every group.",
        ),
        (
            {"expectedVersion": ada.version, "groups": ["a;b"]},
            "Group names cannot contain ; or ,.",
        ),
        (
            {"expectedVersion": ada.version, "groups": ["x" * 101]},
            "group is too long (max 100).",
        ),
        (
            {"expectedVersion": ada.version, "allGroups": "maybe"},
            "allGroups must be true or false.",
        ),
        ({"expectedVersion": ada.version, "weight": "bad"}, "weight"),
        ({"expectedVersion": ada.version, "weight": 2}, "weight"),
    ]:
        with case.subTest(payload=payload):
            response = case.client.patch(
                f"/events/roster/{ada.pk}?code={case.event.code}", payload, format="json"
            )
            case.assertEqual(response.status_code, 400, response.data)
            case.assertIn(message, response.data["error"])
    # None of the rejected payloads touched the groups; "Sent" is the one
    # the bulk update above created.
    case.assertEqual(
        list(case.event.participant_groups.values_list("name", flat=True)),
        ["Faculty", "Sent"],
    )


def assert_group_and_weight_edits(case, ada):
    # ``groups`` overrides the names of a cell and ``allGroups`` its flag;
    # a membership-only edit bumps the version but never the results.
    case.event.refresh_from_db()
    results_revision = case.event.results_revision
    regrouped = case.client.patch(
        f"/events/roster/{ada.pk}?code={case.event.code}",
        {
            "expectedVersion": ada.version,
            "groupName": "ALL; Ignored",
            "groups": ["Students", " students ", "faculty"],
            "allGroups": "false",
        },
        format="json",
    )
    case.assertEqual(regrouped.status_code, 200, regrouped.data)
    case.assertEqual(regrouped.data["participant"]["version"], ada.version + 1)
    case.assertEqual(regrouped.data["participant"]["group"], "Faculty; Students")
    case.assertFalse(regrouped.data["participant"]["allGroups"])
    case.assertEqual(regrouped.data["resultsRevision"], results_revision)
    faculty = case.event.participant_groups.get(name="Faculty")
    sent = case.event.participant_groups.get(name="Sent")
    students = case.event.participant_groups.get(name="Students")
    # Grace joined "Sent" through the bulk update above, so nobody is
    # ungrouped any more and that row is gone.
    case.assertEqual(
        regrouped.data["groups"],
        [
            {"id": faculty.pk, "name": "Faculty", "count": 1, "weight": 1.0, "included": True},
            {"id": sent.pk, "name": "Sent", "count": 1, "weight": 1.0, "included": False},
            {
                "id": students.pk,
                "name": "Students",
                "count": 1,
                "weight": 1.0,
                "included": True,
            },
        ],
    )
    case.assertFalse(case.event.participant_groups.filter(name__iexact="ignored").exists())
    # Without a cell, ``groups``/``allGroups`` edit the current state.
    flagged = case.client.patch(
        f"/events/roster/{ada.pk}?code={case.event.code}",
        {"expectedVersion": ada.version + 1, "allGroups": True},
        format="json",
    )
    case.assertEqual(flagged.status_code, 200, flagged.data)
    case.assertEqual(flagged.data["participant"]["group"], "ALL; Faculty; Students")
    case.assertEqual(flagged.data["participant"]["version"], ada.version + 2)
    case.assertEqual(flagged.data["resultsRevision"], results_revision)
    ada.refresh_from_db()
    case.assertTrue(ada.all_groups)

    direct_member = create_member("direct-weight-edge@example.com")
    direct = Participant.objects.create(
        event=case.event,
        member=direct_member,
        participant_name="Direct",
        availability_inperson=[0, 0],
        availability_virtual=[0, 0],
    )
    created_weight = case.client.patch(
        f"/events/roster/{direct.pk}?code={case.event.code}",
        {
            "expectedVersion": direct.version,
            "name": "Direct renamed",
            "groupName": "",
            "included": "false",
        },
        format="json",
    )
    case.assertEqual(created_weight.status_code, 200, created_weight.data)
    case.assertFalse(Weight.objects.get(participant=direct).included)

    case.event.status = Event.Status.FINALIZED
    case.event.save(update_fields=["status", "updated_at"])
    blocked = case.client.patch(
        f"/events/roster/{direct.pk}?code={case.event.code}",
        {"expectedVersion": direct.version},
        format="json",
    )
    case.assertEqual(blocked.status_code, 409)
