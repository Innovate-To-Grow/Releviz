from apps.scheduling.endpoints.roster_data.summary import roster_stats
from apps.scheduling.models import ParticipantGroup
from apps.scheduling.services.roster_queries.records import roster_queryset
from apps.scheduling.tests.roster_groups.fixtures import (
    RosterGroupTestCase,
    group_entry,
    ungrouped_entry,
)


class RosterGroupStatsTests(RosterGroupTestCase):
    def test_person_in_two_groups_counts_in_both(self):
        one = self.add_participant("One", groups=["Alpha", "Beta"])
        alpha = ParticipantGroup.objects.get(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.get(event=self.event, name="Beta")

        data = self.roster()

        self.assertEqual(
            data["stats"]["groups"], [group_entry(alpha, 1, 1.0), group_entry(beta, 1, 1.0)]
        )
        self.assertEqual(data["stats"]["total"], 1)
        row = data["participants"][0]
        self.assertEqual(row["id"], str(one.pk))
        self.assertEqual(row["group"], "Alpha; Beta")
        self.assertEqual(
            row["groups"],
            [{"id": alpha.pk, "name": "Alpha"}, {"id": beta.pk, "name": "Beta"}],
        )
        self.assertFalse(row["allGroups"])
        self.assertEqual(self.roster_names("group=Alpha"), ["One"])
        self.assertEqual(self.roster_names("group=beta"), ["One"])

    def test_all_groups_person_counts_in_every_group_including_later_ones(self):
        self.add_participant("One", groups=["Alpha"])
        self.add_participant("Everywhere", all_groups=True, weight=0.5)
        alpha = ParticipantGroup.objects.get(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.create(event=self.event, name="Beta")

        data = self.roster()
        self.assertEqual(
            data["stats"]["groups"], [group_entry(alpha, 2, None), group_entry(beta, 1, 0.5)]
        )
        everywhere = data["participants"][1]
        self.assertEqual(everywhere["group"], "ALL")
        self.assertEqual(everywhere["groups"], [])
        self.assertTrue(everywhere["allGroups"])

        created = self.client.post(self.groups_url(), {"name": "Gamma"}, format="json")
        self.assertEqual(created.status_code, 201)
        gamma = ParticipantGroup.objects.get(event=self.event, name="Gamma")
        self.assertEqual(created.data["group"], group_entry(gamma, 1, 0.5))
        self.assertEqual(
            created.data["groups"],
            [group_entry(alpha, 2, None), group_entry(beta, 1, 0.5), group_entry(gamma, 1, 0.5)],
        )

        self.assertEqual(self.roster_names("group=Alpha"), ["One", "Everywhere"])
        for query in ["group=Beta", "group=gamma", "group=%20Gamma%20", "group=Unknown"]:
            with self.subTest(query=query):
                self.assertEqual(self.roster_names(query), ["Everywhere"])
        # Nobody is ungrouped, so no ungrouped row and no match for the filter.
        self.assertNotIn(None, [entry["id"] for entry in self.roster()["stats"]["groups"]])
        self.assertEqual(self.roster_names("group=__ungrouped__"), [])

    def test_ungrouped_filter_and_row_cover_only_people_in_no_group(self):
        one = self.add_participant("One", groups=["Alpha"])
        self.add_participant("Everywhere", all_groups=True)
        loose = self.add_participant("Loose", weight=0.25)
        alpha = ParticipantGroup.objects.get(event=self.event, name="Alpha")

        data = self.roster("group=__ungrouped__")
        self.assertEqual([row["name"] for row in data["participants"]], ["Loose"])
        self.assertEqual(data["pagination"]["total"], 1)
        # The group list always describes the whole roster, filter or not.
        self.assertEqual(
            data["stats"]["groups"], [group_entry(alpha, 2, 1.0), ungrouped_entry(1, 0.25)]
        )
        loose_row = data["participants"][0]
        self.assertEqual(loose_row["group"], "")
        self.assertEqual(loose_row["groups"], [])
        self.assertFalse(loose_row["allGroups"])

        loose.groups.add(alpha)
        self.assertEqual(self.roster_names("group=__ungrouped__"), [])
        self.assertEqual(self.roster()["stats"]["groups"], [group_entry(alpha, 3, None)])

        one.groups.clear()
        # A blank group filter is ignored rather than treated as ungrouped.
        self.assertEqual(self.roster_names("group="), ["One", "Everywhere", "Loose"])
        self.assertEqual(self.roster_names("group=__ungrouped__"), ["One"])
        self.assertEqual(
            self.roster()["stats"]["groups"], [group_entry(alpha, 2, None), ungrouped_entry(1, 1.0)]
        )

    def test_search_matches_group_names(self):
        self.add_participant("Alice", groups=["Faculty"])
        self.add_participant("Bob", groups=["Students"])
        self.add_participant("Carol", all_groups=True)

        self.assertEqual(self.roster_names("search=facul"), ["Alice"])
        self.assertEqual(self.roster_names("search=STUD"), ["Bob"])
        self.assertEqual(self.roster_names("search=Ali"), ["Alice"])
        # The ALL flag is not a name, so a search never reaches Carol via it.
        self.assertEqual(self.roster_names("search=all"), [])
        self.assertEqual(self.roster_names("search=t"), ["Alice", "Bob"])
        self.assertEqual(self.roster_names("search=t&group=Students"), ["Bob"])

    def test_group_weight_is_shared_or_none_when_mixed(self):
        self.add_participant("One", groups=["Alpha", "Beta"], weight=0.5)
        self.add_participant("Two", groups=["Alpha"], weight=0.5)
        self.add_participant("Three", groups=["Beta"])
        self.add_participant("Four", groups=["Gamma"], weight=0.5, included=False)
        empty = ParticipantGroup.objects.create(event=self.event, name="Empty")
        alpha = ParticipantGroup.objects.get(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.get(event=self.event, name="Beta")
        gamma = ParticipantGroup.objects.get(event=self.event, name="Gamma")

        self.assertEqual(
            self.roster()["stats"]["groups"],
            [
                group_entry(alpha, 2, 0.5),
                group_entry(beta, 2, None),
                group_entry(empty, 0, None),
                group_entry(gamma, 1, 0.5, included=False),
            ],
        )

    def test_participant_group_strings_cover_every_shape(self):
        self.add_participant("Single", groups=["A"])
        self.add_participant("Pair", groups=["A", "B"])
        self.add_participant("Everywhere", all_groups=True)
        self.add_participant("Both", groups=["A"], all_groups=True)
        self.add_participant("None")
        a = ParticipantGroup.objects.get(event=self.event, name="A")
        b = ParticipantGroup.objects.get(event=self.event, name="B")

        rows = self.roster()["participants"]

        self.assertEqual(
            [(row["name"], row["group"], row["groups"], row["allGroups"]) for row in rows],
            [
                ("Single", "A", [{"id": a.pk, "name": "A"}], False),
                ("Pair", "A; B", [{"id": a.pk, "name": "A"}, {"id": b.pk, "name": "B"}], False),
                ("Everywhere", "ALL", [], True),
                ("Both", "ALL; A", [{"id": a.pk, "name": "A"}], True),
                ("None", "", [], False),
            ],
        )
        self.assertEqual(self.roster_names("group=A"), ["Single", "Pair", "Everywhere", "Both"])
        self.assertEqual(self.roster_names("group=B"), ["Pair", "Everywhere", "Both"])
        self.assertEqual(self.roster_names("group=__ungrouped__"), ["None"])

    def test_roster_stats_defaults_to_the_filtered_queryset(self):
        self.add_participant("One", groups=["Alpha"])
        self.add_participant("Two", groups=["Beta"], weight=0.5)
        alpha = ParticipantGroup.objects.get(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.get(event=self.event, name="Beta")
        queryset = roster_queryset(self.event).filter(participant_name="One")

        stats = roster_stats(self.event, queryset)

        # Memberships of people outside the queryset are not counted.
        self.assertEqual(stats["groups"], [group_entry(alpha, 1, 1.0), group_entry(beta, 0, None)])
        self.assertEqual(stats["total"], 1)
        whole = roster_stats(self.event, queryset, groups_queryset=roster_queryset(self.event))
        self.assertEqual(whole["groups"], [group_entry(alpha, 1, 1.0), group_entry(beta, 1, 0.5)])
        self.assertEqual(whole["total"], 1)
