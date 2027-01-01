from apps.scheduling.models import Weight
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.tests.results_aggregation.access_fixtures import AggregationPermissionApiCase


class AccessTests(AggregationPermissionApiCase):
    def test_direct_api_access_and_result_visibility_matrix(self):
        self.event.blocked_slots = {"weekday:1": [6]}
        self.event.save(update_fields=["blocked_slots"])
        recompute_event_results(self.event.pk)
        self.assertEqual(self.client.get("/events/results").status_code, 401)

        self.authenticate(self.unrelated)
        unrelated_participants = self.client.get(f"/events/participants?code={self.event.code}")
        self.assertEqual(unrelated_participants.status_code, 403)
        self.assertEqual(
            self.client.get(f"/events/results?code={self.event.code}").status_code,
            403,
        )

        self.authenticate(self.first)
        own_only = self.client.get(f"/events/participants?code={self.event.code}")
        self.assertEqual(own_only.status_code, 200)
        self.assertEqual(
            [participant["id"] for participant in own_only.data["participants"]],
            [str(self.first.pk)],
        )
        self.assertIn("private", own_only["Cache-Control"])
        self.assertIn("no-store", own_only["Cache-Control"])
        self.assertIn("Authorization", own_only["Vary"])
        self.assertEqual(
            self.client.get(f"/events/results?code={self.event.code}").status_code,
            403,
        )

        self.authenticate(self.organizer)
        organizer_list = self.client.get(f"/events/participants?code={self.event.code}")
        self.assertEqual(len(organizer_list.data["participants"]), 3)
        invalid_page = self.client.get(f"/events/participants?code={self.event.code}&page=0")
        self.assertEqual(invalid_page.status_code, 400)
        organizer_results = self.client.get(f"/events/results?code={self.event.code}")
        self.assertEqual(organizer_results.status_code, 200)
        self.assertEqual(organizer_results.data["status"], "fresh")
        self.assertEqual(organizer_results.data["computedRevision"], 1)
        self.assertEqual(organizer_results.data["results"]["countedResponseTotal"], 2)
        self.assertEqual(organizer_results.data["results"]["unansweredParticipantTotal"], 1)
        self.assertEqual(
            organizer_results.data["results"]["channels"]["inperson"]["unweighted"],
            [0.5] * 6 + [0.0],
        )
        self.assertEqual(organizer_results.data["results"]["blockedSlotIndices"], [6])
        self.assertIn("private", organizer_results["Cache-Control"])

        # The stored setting never opens results or the roster to participants.
        for permission in ("all_after_submit", "realtime"):
            self.event.participant_view_permission = permission
            self.event.save(update_fields=["participant_view_permission"])
            for member in (self.unsubmitted, self.first):
                with self.subTest(permission=permission, member=member.email):
                    self.authenticate(member)
                    listing = self.client.get(f"/events/participants?code={self.event.code}")
                    self.assertEqual(
                        [participant["id"] for participant in listing.data["participants"]],
                        [str(member.pk)],
                    )
                    self.assertEqual(
                        self.client.get(f"/events/results?code={self.event.code}").status_code,
                        403,
                    )

        Weight.objects.create(
            event=self.event,
            participant=self.draft_participant,
            included=False,
        )
        self.authenticate(self.unsubmitted)
        self.assertEqual(
            self.client.get(f"/events/results?code={self.event.code}").status_code,
            403,
        )

        self.authenticate(self.organizer)
        self.assertEqual(self.client.get("/events/results").status_code, 400)
        self.assertEqual(self.client.get("/events/results?code=NOPE").status_code, 404)
