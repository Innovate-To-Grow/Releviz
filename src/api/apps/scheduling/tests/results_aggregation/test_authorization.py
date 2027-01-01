from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.tests.results_aggregation.access_fixtures import AggregationPermissionApiCase


class AuthorizationTests(AggregationPermissionApiCase):
    def test_canonical_permission_and_weight_api(self):
        self.authenticate(self.organizer)
        created = self.client.post(
            "/events",
            {
                "name": "Legacy client",
                "participantViewPermission": "all",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(
            created.data["event"]["participantViewPermission"],
            "all_after_submit",
        )

        legacy = self.client.put(
            f"/events/weights?code={self.event.code}",
            {
                "weights": [
                    {
                        "participantId": str(self.first.pk),
                        "weight": 0.75,
                        "included": 1,
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(legacy.status_code, 405)

        updated = self.client.patch(
            f"/events/roster/{self.first_participant.pk}?code={self.event.code}",
            {
                "expectedVersion": self.first_participant.version,
                "weight": 0.75,
                "included": True,
            },
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["participant"]["weight"], 0.75)
        self.assertNotIn("required", updated.data["participant"])
        recompute_event_results(self.event.pk)
        results = self.client.get(f"/events/results?code={self.event.code}")
        self.assertEqual(
            results.data["results"]["calculationBasis"]["weighted"]["totalWeight"],
            1.75,
        )
        self.assertIn("channels", results.data["results"])

        self.first_participant.refresh_from_db()
        preserved = self.client.patch(
            f"/events/roster/{self.first_participant.pk}?code={self.event.code}",
            {"expectedVersion": self.first_participant.version},
            format="json",
        )
        self.assertEqual(preserved.status_code, 200)
        self.assertEqual(preserved.data["participant"]["weight"], 0.75)
        self.assertNotIn("required", preserved.data["participant"])

        invalid = self.client.patch(
            f"/events/roster/{self.first_participant.pk}?code={self.event.code}",
            {"expectedVersion": self.first_participant.version, "weight": 2},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
