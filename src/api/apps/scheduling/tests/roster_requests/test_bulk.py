import uuid
from unittest.mock import patch

from apps.scheduling.models import RosterBulkUpdateReceipt, Weight
from apps.scheduling.tests.roster_requests.bulk_groups import assert_bulk_group_updates
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class BulkTests(RosterImportDatabaseEdgeCase):
    def test_bulk_selectors_validation_new_and_existing_weights(self):
        batch = self.preview(
            "name,email,group\nOne,one-bulk-edge@example.com,A\nTwo,two-bulk-edge@example.com,"
        )
        self.assertEqual(self.commit(batch).status_code, 201)
        participants = list(self.event.participants.order_by("participant_name"))

        missing_key = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {"group": "A", "updates": {"group": "X"}},
            format="json",
        )
        self.assertEqual(missing_key.status_code, 400)
        self.assertIn("idempotencyKey", missing_key.data["error"])

        cases = [
            ({}, "updates"),
            ({"participantIds": [], "updates": {"group": "X"}}, "non-empty"),
            ({"updates": {"group": "X"}}, "Choose"),
            ({"group": "A", "updates": {"unknown": 1}}, "Unknown"),
            ({"filter": [], "updates": {"group": "X"}}, "filter must be an object"),
            ({"group": "A", "updates": {"group": "x" * 101}}, "too long"),
            (
                {"group": "A", "updates": {"addGroups": "X"}},
                "addGroups must be an array of group names.",
            ),
            (
                {"group": "A", "updates": {"addGroups": ["ALL"]}},
                "ALL is reserved for every group.",
            ),
            (
                {"group": "A", "updates": {"removeGroups": [1]}},
                "removeGroups must be an array of group names.",
            ),
            (
                {"group": "A", "updates": {"allGroups": "maybe"}},
                "allGroups must be true or false.",
            ),
        ]
        for payload, message in cases:
            with self.subTest(payload=payload):
                response = self.client.patch(
                    f"/events/roster/bulk?code={self.event.code}",
                    {**payload, "idempotencyKey": str(uuid.uuid4())},
                    format="json",
                )
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn(message, response.data["error"])

        unknown_request = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "group": "A",
                "updates": {"group": "X"},
                "unexpected": True,
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(unknown_request.status_code, 400)
        self.assertIn("Unknown bulk request field", unknown_request.data["error"])

        invalid_uuid = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "participantIds": ["bad"],
                "updates": {"group": "X"},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(invalid_uuid.status_code, 400)
        self.assertIn("invalid", invalid_uuid.data["error"])

        with patch(
            "apps.scheduling.endpoints.roster.bulk.bulk_selector",
            side_effect=ValueError("invalid participant identifier"),
        ):
            invalid_value = self.client.patch(
                f"/events/roster/bulk?code={self.event.code}",
                {
                    "group": "A",
                    "updates": {"group": "X"},
                    "idempotencyKey": str(uuid.uuid4()),
                },
                format="json",
            )
        self.assertEqual(invalid_value.status_code, 400)
        self.assertEqual(invalid_value.data["error"], "A participant id is invalid.")

        with patch("apps.scheduling.services.roster_queries.selectors.MAX_ROSTER_ROWS", 1):
            too_many = self.client.patch(
                f"/events/roster/bulk?code={self.event.code}",
                {
                    "participantIds": [str(item.pk) for item in participants],
                    "updates": {"group": "X"},
                    "idempotencyKey": str(uuid.uuid4()),
                },
                format="json",
            )
        self.assertEqual(too_many.status_code, 400)

        first = participants[0]
        Weight.objects.filter(participant=first).delete()
        update_key = uuid.uuid4()
        update_payload = {
            "participantIds": [str(item.pk) for item in participants],
            "updates": {"groupName": "Unified", "weight": 0.4, "included": False},
            "idempotencyKey": str(update_key),
        }
        changed = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            update_payload,
            format="json",
        )
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertFalse(changed.data["idempotent"])
        self.assertEqual(changed.data["updatedCount"], 2)
        self.assertEqual(
            sorted(Weight.objects.filter(event=self.event).values_list("weight", flat=True)),
            [0.4, 0.4],
        )
        revision = changed.data["resultsRevision"]
        replay = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            update_payload,
            format="json",
        )
        self.assertEqual(replay.status_code, 200, replay.data)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(replay.data["updatedCount"], 2)
        self.assertEqual(replay.data["resultsRevision"], revision)
        self.assertEqual(
            RosterBulkUpdateReceipt.objects.filter(
                event=self.event,
                idempotency_key=update_key,
            ).count(),
            1,
        )
        conflict = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                **update_payload,
                "updates": {"weight": 0.8},
            },
            format="json",
        )
        self.assertEqual(conflict.status_code, 409)

        assert_bulk_group_updates(self)
