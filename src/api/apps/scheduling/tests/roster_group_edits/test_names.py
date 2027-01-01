from apps.scheduling.models import EventResultSnapshot, ParticipantGroup
from apps.scheduling.tests.roster_groups.fixtures import (
    TOO_MANY_GROUPS,
    RosterGroupTestCase,
    group_entry,
)


class NamesTests(RosterGroupTestCase):
    def test_group_cell_creates_missing_groups_and_sets_both(self):
        one = self.add_participant("One")

        response = self.patch_participant(one, {"group": "A; B"})

        self.assertEqual(response.status_code, 200)
        a = ParticipantGroup.objects.get(event=self.event, name="A")
        b = ParticipantGroup.objects.get(event=self.event, name="B")
        participant = response.data["participant"]
        self.assertEqual(participant["group"], "A; B")
        self.assertEqual(
            participant["groups"], [{"id": a.pk, "name": "A"}, {"id": b.pk, "name": "B"}]
        )
        self.assertFalse(participant["allGroups"])
        self.assertEqual(participant["version"], 2)
        self.assertEqual(response.data["resultsRevision"], 1)
        self.assertEqual(response.data["groups"], [group_entry(a, 1, 1.0), group_entry(b, 1, 1.0)])
        one.refresh_from_db()
        self.assertEqual(one.version, 2)
        self.assertEqual(self.group_names(one), ["A", "B"])
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 1)
        self.assertFalse(EventResultSnapshot.objects.filter(event=self.event).exists())

    def test_group_cell_accepts_commas_and_is_served_with_semicolons(self):
        one = self.add_participant("One")

        response = self.patch_participant(one, {"group": "Faculty, Team 3; all"})

        self.assertEqual(response.status_code, 200, response.data)
        participant = response.data["participant"]
        self.assertEqual(participant["group"], "ALL; Faculty; Team 3")
        self.assertEqual([group["name"] for group in participant["groups"]], ["Faculty", "Team 3"])
        self.assertTrue(participant["allGroups"])
        self.assertEqual(self.group_names(one), ["Faculty", "Team 3"])
        # The bulk cell splits the same way.
        two = self.add_participant("Two")
        bulk = self.bulk({"participantIds": [two.pk]}, {"group": "Guests,Faculty"})
        self.assertEqual(bulk.status_code, 200, bulk.data)
        self.assertEqual(self.group_names(two), ["Faculty", "Guests"])
        self.assertEqual(
            list(self.event.participant_groups.values_list("name", flat=True)),
            ["Faculty", "Guests", "Team 3"],
        )

    def test_groups_array_and_all_groups_flag(self):
        one = self.add_participant("One", groups=["Old"])

        response = self.patch_participant(one, {"groups": ["A"], "allGroups": True})

        self.assertEqual(response.status_code, 200)
        a = ParticipantGroup.objects.get(event=self.event, name="A")
        participant = response.data["participant"]
        self.assertEqual(participant["group"], "ALL; A")
        self.assertEqual(participant["groups"], [{"id": a.pk, "name": "A"}])
        self.assertTrue(participant["allGroups"])
        one.refresh_from_db()
        self.assertTrue(one.all_groups)
        self.assertEqual(self.group_names(one), ["A"])

        # Duplicate spellings collapse onto the first one.
        deduped = self.patch_participant(one, {"groups": [" B ", "b", "A", "C"]})
        self.assertEqual(deduped.status_code, 200)
        self.assertEqual(deduped.data["participant"]["group"], "ALL; A; B; C")
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 4)

        cleared_flag = self.patch_participant(one, {"allGroups": False})
        self.assertEqual(cleared_flag.status_code, 200)
        self.assertEqual(cleared_flag.data["participant"]["group"], "A; B; C")
        self.assertFalse(cleared_flag.data["participant"]["allGroups"])

    def test_groups_array_validation(self):
        one = self.add_participant("One", groups=["A"])
        cases = [
            ({"groups": "x"}, "groups must be an array of group names."),
            ({"groups": ["A", 1]}, "groups must be an array of group names."),
            ({"groups": None}, "groups must be an array of group names."),
            ({"groups": ["ALL"]}, "ALL is reserved for every group."),
            ({"groups": [""]}, "Group name is required."),
            ({"groups": ["a;b"]}, "Group names cannot contain ; or ,."),
            ({"groups": ["x" * 101]}, "group is too long (max 100)."),
            ({"group": "B; " + "x" * 101}, "group is too long (max 100)."),
            ({"allGroups": "maybe"}, "allGroups must be true or false."),
            ({"allGroups": None}, "allGroups must be true or false."),
        ]
        for payload, message in cases:
            with self.subTest(payload=payload):
                response = self.patch_participant(one, payload)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data, {"error": message})
        one.refresh_from_db()
        self.assertEqual(one.version, 1)
        self.assertEqual(self.group_names(one), ["A"])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

        coerced = self.patch_participant(one, {"allGroups": "yes"})
        self.assertEqual(coerced.status_code, 200)
        self.assertTrue(coerced.data["participant"]["allGroups"])
        self.assertEqual(coerced.data["participant"]["group"], "ALL; A")

    def test_groups_array_and_cell_are_capped_at_one_hundred_names(self):
        one = self.add_participant("One", groups=["A"])
        names = [f"g{index}" for index in range(101)]

        for payload in [{"groups": names}, {"group": "; ".join(names)}]:
            with self.subTest(key=next(iter(payload))):
                response = self.patch_participant(one, payload)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data, {"error": TOO_MANY_GROUPS})
        self.assertEqual(self.group_names(one), ["A"])
        self.assertEqual(self.versions(one), (1,))
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

        accepted = self.patch_participant(one, {"groups": names[:100]})
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(len(accepted.data["participant"]["groups"]), 100)
        self.assertEqual(self.versions(one), (2,))
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 101)
