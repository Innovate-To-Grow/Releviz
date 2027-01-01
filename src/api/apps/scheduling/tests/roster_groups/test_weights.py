from apps.scheduling.models import ParticipantGroup, Weight
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase, group_entry


class RosterGroupWeightTests(RosterGroupTestCase):
    def test_group_weight_applies_to_every_member_including_multi_group_people(self):
        person = self.add_participant("Person", groups=["A", "B"])
        # Second already carries a weight row; Person's is created by the edit.
        second = self.add_participant("Second", groups=["A"], weight=1.0)
        third = self.add_participant("Third", groups=["B"])
        a = ParticipantGroup.objects.get(event=self.event, name="A")
        b = ParticipantGroup.objects.get(event=self.event, name="B")
        self.assertEqual(
            self.roster()["stats"]["groups"], [group_entry(a, 2, 1.0), group_entry(b, 2, 1.0)]
        )

        response = self.bulk({"group": "A"}, {"weight": 0.6})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            {"updatedCount": 2, "matchedCount": 2, "resultsRevision": 2, "idempotent": False},
        )
        self.assertEqual(
            {
                weight.participant_id: (weight.weight, weight.included)
                for weight in Weight.objects.filter(event=self.event)
            },
            {person.pk: (0.6, True), second.pk: (0.6, True)},
        )
        third.refresh_from_db()
        self.assertEqual(third.version, 1)
        # A shares 0.6; B mixes Person's 0.6 with Third's default 1.0.
        self.assertEqual(
            self.roster()["stats"]["groups"], [group_entry(a, 2, 0.6), group_entry(b, 2, None)]
        )
        self.assertEqual(self.group_names(person), ["A", "B"])

        # Re-sending the same weight changes nobody and leaves results alone.
        again = self.bulk({"group": "A"}, {"weight": 0.6})
        self.assertEqual(again.status_code, 200)
        self.assertEqual(
            again.data,
            {"updatedCount": 0, "matchedCount": 2, "resultsRevision": 2, "idempotent": False},
        )
