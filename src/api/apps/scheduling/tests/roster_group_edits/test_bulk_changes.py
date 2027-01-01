from apps.scheduling.models import EventResultSnapshot, ParticipantGroup
from apps.scheduling.tests.roster_groups.fixtures import TOO_MANY_GROUPS, RosterGroupTestCase


class BulkChangesTests(RosterGroupTestCase):
    def test_add_groups_keeps_other_memberships_and_creates_missing(self):
        one = self.add_participant("One", groups=["A"])
        two = self.add_participant("Two", groups=["B"])

        response = self.bulk({"participantIds": [one.pk]}, {"addGroups": [" b ", "New", "new"]})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            {"updatedCount": 1, "matchedCount": 1, "resultsRevision": 1, "idempotent": False},
        )
        self.assertEqual(self.group_names(one), ["A", "B", "New"])
        self.assertEqual(self.group_names(two), ["B"])
        self.assertEqual(
            sorted(
                ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)
            ),
            ["A", "B", "New"],
        )
        one.refresh_from_db()
        two.refresh_from_db()
        self.assertEqual((one.version, two.version), (2, 1))
        self.assertFalse(EventResultSnapshot.objects.filter(event=self.event).exists())

    def test_remove_groups_removes_only_the_named_one_and_ignores_unknown(self):
        one = self.add_participant("One", groups=["A", "B"])

        response = self.bulk({"participantIds": [one.pk]}, {"removeGroups": [" a ", "Nope", ""]})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["updatedCount"], 1)
        self.assertEqual(response.data["resultsRevision"], 1)
        self.assertEqual(self.group_names(one), ["B"])
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event, name="Nope").exists())
        self.assertTrue(ParticipantGroup.objects.filter(event=self.event, name="A").exists())

        again = self.bulk({"participantIds": [one.pk]}, {"removeGroups": ["Nope", "a"]})
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.data["updatedCount"], 0)
        self.assertEqual(again.data["matchedCount"], 1)
        one.refresh_from_db()
        self.assertEqual(one.version, 2)

    def test_all_groups_true_and_false(self):
        one = self.add_participant("One", groups=["A"])
        two = self.add_participant("Two", groups=["B"], all_groups=True)
        selector = {"participantIds": [one.pk, two.pk]}

        flagged = self.bulk(selector, {"allGroups": True})
        self.assertEqual(flagged.status_code, 200)
        self.assertEqual((flagged.data["updatedCount"], flagged.data["matchedCount"]), (1, 2))
        one.refresh_from_db()
        two.refresh_from_db()
        self.assertTrue(one.all_groups)
        self.assertTrue(two.all_groups)
        self.assertEqual((one.version, two.version), (2, 1))
        self.assertEqual(self.group_names(one), ["A"])

        cleared = self.bulk(selector, {"allGroups": "false"})
        self.assertEqual(cleared.status_code, 200)
        self.assertEqual((cleared.data["updatedCount"], cleared.data["matchedCount"]), (2, 2))
        one.refresh_from_db()
        two.refresh_from_db()
        self.assertFalse(one.all_groups)
        self.assertFalse(two.all_groups)
        self.assertEqual(self.group_names(two), ["B"])
        self.assertEqual(cleared.data["resultsRevision"], 1)

    def test_blank_group_clears_memberships_and_the_flag(self):
        one = self.add_participant("One", groups=["A"], all_groups=True)
        two = self.add_participant("Two", groups=["B"])

        response = self.bulk({"participantIds": [one.pk, two.pk]}, {"group": ""})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["updatedCount"], 2)
        one.refresh_from_db()
        two.refresh_from_db()
        self.assertFalse(one.all_groups)
        self.assertEqual(self.group_names(one), [])
        self.assertEqual(self.group_names(two), [])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)

        aliased = self.bulk({"participantIds": [one.pk]}, {"groupName": "ALL; C"})
        self.assertEqual(aliased.status_code, 200)
        one.refresh_from_db()
        self.assertTrue(one.all_groups)
        self.assertEqual(self.group_names(one), ["C"])

        # An explicit flag wins over the cell's ALL token.
        overridden = self.bulk(
            {"participantIds": [one.pk]}, {"group": "ALL; D", "allGroups": False}
        )
        self.assertEqual(overridden.status_code, 200)
        one.refresh_from_db()
        self.assertFalse(one.all_groups)
        self.assertEqual(self.group_names(one), ["D"])

    def test_group_update_validation(self):
        one = self.add_participant("One", groups=["A"])
        cases = [
            ({"addGroups": "A"}, "addGroups must be an array of group names."),
            ({"addGroups": ["A", 5]}, "addGroups must be an array of group names."),
            ({"addGroups": None}, "addGroups must be an array of group names."),
            ({"addGroups": ["ALL"]}, "ALL is reserved for every group."),
            ({"addGroups": [""]}, "Group name is required."),
            ({"addGroups": ["a;b"]}, "Group names cannot contain ; or ,."),
            ({"removeGroups": "A"}, "removeGroups must be an array of group names."),
            ({"removeGroups": [1]}, "removeGroups must be an array of group names."),
            ({"allGroups": "maybe"}, "allGroups must be true or false."),
            ({"group": "x" * 101}, "group is too long (max 100)."),
        ]
        for updates, message in cases:
            with self.subTest(updates=updates):
                response = self.bulk({"participantIds": [one.pk]}, updates)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data, {"error": message})
        one.refresh_from_db()
        self.assertEqual(one.version, 1)
        self.assertEqual(self.group_names(one), ["A"])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_group_lists_are_capped_at_one_hundred_names(self):
        one = self.add_participant("One", groups=["A"])
        names = [f"g{index}" for index in range(101)]

        for updates in [
            {"addGroups": names},
            {"removeGroups": names},
            {"group": "; ".join(names)},
        ]:
            with self.subTest(key=next(iter(updates))):
                response = self.bulk({"participantIds": [one.pk]}, updates)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data, {"error": TOO_MANY_GROUPS})
        self.assertEqual(self.group_names(one), ["A"])
        self.assertEqual(self.versions(one), (1,))
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

        # Exactly one hundred unknown names to remove is fine and changes nobody.
        boundary = self.bulk({"participantIds": [one.pk]}, {"removeGroups": names[:100]})
        self.assertEqual(boundary.status_code, 200)
        self.assertEqual((boundary.data["updatedCount"], boundary.data["matchedCount"]), (0, 1))
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)
