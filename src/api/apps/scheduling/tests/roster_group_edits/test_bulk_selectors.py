from apps.scheduling.models import EventResultSnapshot, ParticipantGroup
from apps.scheduling.tests.roster_group_service.queries import membership_deletes
from apps.scheduling.tests.roster_groups.fixtures import MEMBERSHIPS, RosterGroupTestCase


class BulkSelectorsTests(RosterGroupTestCase):
    def test_add_groups_collapses_case_variants_onto_one_group(self):
        one = self.add_participant("One")

        response = self.bulk({"participantIds": [one.pk]}, {"addGroups": ["A", "a"]})

        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data["updatedCount"], response.data["matchedCount"]), (1, 1))
        # The first spelling wins and only one membership row is written.
        self.assertEqual(
            list(ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)),
            ["A"],
        )
        self.assertEqual(self.group_names(one), ["A"])
        self.assertEqual(MEMBERSHIPS.objects.filter(participant=one).count(), 1)

    def test_dropping_memberships_runs_one_delete_whatever_the_selection_size(self):
        ParticipantGroup.objects.create(event=self.event, name="Other")
        bystander = self.add_participant("Bystander", groups=["A"])
        cases = [
            ({"group": ""}, []),
            ({"removeGroups": ["A"]}, []),
            ({"group": "Other"}, ["Other"]),
        ]
        for updates, expected in cases:
            with self.subTest(updates=updates):
                few = [self.add_participant("Few", groups=["A"]) for _ in range(5)]
                many = [self.add_participant("Many", groups=["A"]) for _ in range(30)]

                few_queries = self.bulk_queries(few, updates)
                many_queries = self.bulk_queries(many, updates)

                deletes = membership_deletes(many_queries)
                self.assertEqual(len(deletes), 1, deletes)
                # The dropped rows go by their own primary keys, not per person.
                self.assertIn('"scheduling_participant_groups"."id" IN (', deletes[0])
                self.assertEqual(len(membership_deletes(few_queries)), 1)
                # Nothing in the request scales with the number of people.
                self.assertEqual(len(few_queries), len(many_queries))
                for participant in [*few, *many]:
                    self.assertEqual(self.group_names(participant), expected)
                self.assertEqual(self.group_names(bystander), ["A"])

    def test_group_selector_includes_all_groups_people(self):
        one = self.add_participant("One", groups=["A"])
        everywhere = self.add_participant("Everywhere", all_groups=True)
        two = self.add_participant("Two", groups=["B"])

        response = self.bulk({"group": " a "}, {"addGroups": ["C"]})

        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data["updatedCount"], response.data["matchedCount"]), (2, 2))
        self.assertEqual(self.group_names(one), ["A", "C"])
        self.assertEqual(self.group_names(everywhere), ["C"])
        self.assertEqual(self.group_names(two), ["B"])
        everywhere.refresh_from_db()
        self.assertTrue(everywhere.all_groups)

        filtered = self.bulk({"filter": {"group": "B"}}, {"removeGroups": ["B"]})
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual((filtered.data["updatedCount"], filtered.data["matchedCount"]), (1, 2))
        self.assertEqual(self.group_names(two), [])

    def test_blank_group_selector_selects_only_ungrouped_people(self):
        one = self.add_participant("One", groups=["A"])
        everywhere = self.add_participant("Everywhere", all_groups=True)
        loose = self.add_participant("Loose")

        for selector in [{"group": ""}, {"group": "   "}, {"group": None}]:
            with self.subTest(selector=selector):
                response = self.bulk(selector, {"allGroups": False})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data["matchedCount"], 1)
                self.assertEqual(response.data["updatedCount"], 0)

        response = self.bulk({"group": ""}, {"addGroups": ["Fresh"]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data["updatedCount"], response.data["matchedCount"]), (1, 1))
        self.assertEqual(self.group_names(loose), ["Fresh"])
        self.assertEqual(self.group_names(one), ["A"])
        self.assertEqual(self.group_names(everywhere), [])
        # Nobody is ungrouped any more.
        empty = self.bulk({"group": ""}, {"addGroups": ["Fresh"]})
        self.assertEqual(empty.status_code, 200)
        self.assertEqual((empty.data["updatedCount"], empty.data["matchedCount"]), (0, 0))

    def test_membership_only_edits_count_changed_people_only(self):
        one = self.add_participant("One", groups=["A"])
        two = self.add_participant("Two", groups=["A", "B"])

        response = self.bulk({"participantIds": [one.pk, two.pk]}, {"addGroups": ["B"]})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            {"updatedCount": 1, "matchedCount": 2, "resultsRevision": 1, "idempotent": False},
        )
        one.refresh_from_db()
        two.refresh_from_db()
        self.assertEqual((one.version, two.version), (2, 1))
        self.assertEqual(self.group_names(one), ["A", "B"])
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 1)
        self.assertFalse(EventResultSnapshot.objects.filter(event=self.event).exists())
