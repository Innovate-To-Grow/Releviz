from apps.scheduling.models import Weight
from apps.scheduling.services.results import build_event_results

from .fixtures import ResponseOwnershipCase, client_for


class ResultsExclusionTests(ResponseOwnershipCase):
    def test_leaving_someone_out_of_the_results_never_locks_their_response(self):
        member = self.fresh_full_account("left-out")
        entry = self.roster_row(member)
        left_out = self.organizer_client.patch(
            f"/events/roster/{entry['id']}?code={self.event.code}",
            {"included": False, "expectedVersion": entry["version"]},
            format="json",
        )
        self.assertEqual(left_out.status_code, 200, left_out.data)
        self.assertFalse(self.roster_row(member)["included"])

        # The organizer can still enter it for them, and they can still answer.
        self.assertEqual(self.organizer_write(member, (1, 0)).status_code, 200)
        own_client = client_for(member)
        draft = self.put(
            own_client,
            member,
            {"availabilityInperson": [0, 1], "expectedVersion": self.version(member)},
        )
        self.assertEqual(draft.status_code, 200, draft.data)
        submitted = self.put(
            own_client, member, {"submitted": 1, "expectedVersion": self.version(member)}
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)
        row = self.row(member)
        self.assertTrue(row.submitted)
        self.assertEqual(row.availability_inperson, [0, 1])
        self.assertIsNotNone(row.response_claimed_at)

        # The results skip them until they count again.
        results = build_event_results(self.event)
        self.assertEqual(results["countedResponseTotal"], 0)
        self.assertEqual(results["exclusionReasons"]["organizerExcluded"], 1)
        Weight.objects.filter(participant=row).update(included=True)
        self.assertEqual(build_event_results(self.event)["countedResponseTotal"], 1)
