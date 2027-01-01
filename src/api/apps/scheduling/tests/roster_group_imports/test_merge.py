from apps.scheduling.models import Participant, ParticipantGroup
from apps.scheduling.tests.roster_group_imports.fixtures import (
    RosterGroupImportTestCase,
    event_group_names,
    group_names,
)


class MergeTests(RosterGroupImportTestCase):
    def test_merge_into_an_empty_roster_creates_groups_once_and_counts_all_members(self):
        committed = self.import_rows(
            "name\temail\tgroup\n"
            "Fay\tfay@example.com\tFaculty\n"
            "Gil\tgil@example.com\tfaculty; Team 3\n"
            "Hal\thal@example.com\tALL\n"
            "Ivy\tivy@example.com\tALL; Faculty\n"
            "Jon\tjon@example.com\t\n"
        )
        self.assertEqual(committed.data["receipt"]["createdCount"], 5)
        self.assertEqual(committed.data["receipt"]["updatedCount"], 0)

        # "faculty" reused "Faculty" instead of creating a case variant.
        self.assertEqual(event_group_names(self.event), ["Faculty", "Team 3"])
        faculty = ParticipantGroup.objects.get(event=self.event, name="Faculty")
        team = ParticipantGroup.objects.get(event=self.event, name="Team 3")

        fay = self.participant("fay@example.com")
        gil = self.participant("gil@example.com")
        hal = self.participant("hal@example.com")
        ivy = self.participant("ivy@example.com")
        jon = self.participant("jon@example.com")
        self.assertEqual(group_names(fay), ["Faculty"])
        self.assertEqual(group_names(gil), ["Faculty", "Team 3"])
        self.assertEqual(group_names(hal), [])
        self.assertEqual(group_names(ivy), ["Faculty"])
        self.assertEqual(group_names(jon), [])
        self.assertEqual(
            [person.all_groups for person in (fay, gil, hal, ivy, jon)],
            [False, False, True, True, False],
        )
        self.assertEqual(
            list(Participant.objects.filter(event=self.event).values_list("version", flat=True)),
            [1] * 5,
        )

        roster = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200, roster.data)
        self.assertEqual(roster.data["stats"]["total"], 5)
        self.assertEqual(
            roster.data["stats"]["groups"],
            [
                {"id": faculty.pk, "name": "Faculty", "count": 4, "weight": 1.0, "included": True},
                {"id": team.pk, "name": "Team 3", "count": 3, "weight": 1.0, "included": True},
                {"id": None, "name": "", "count": 1, "weight": 1.0, "included": True},
            ],
        )
        memberships = {
            row["name"]: (row["group"], row["groups"], row["allGroups"])
            for row in roster.data["participants"]
        }
        faculty_entry = {"id": faculty.pk, "name": "Faculty"}
        team_entry = {"id": team.pk, "name": "Team 3"}
        self.assertEqual(
            memberships,
            {
                "Fay": ("Faculty", [faculty_entry], False),
                "Gil": ("Faculty; Team 3", [faculty_entry, team_entry], False),
                "Hal": ("ALL", [], True),
                "Ivy": ("ALL; Faculty", [faculty_entry], True),
                "Jon": ("", [], False),
            },
        )

    def test_merge_onto_an_existing_person_adds_the_cell_to_their_groups(self):
        first = self.import_rows("name\temail\tgroup\nX\tx@example.com\tFaculty\n")
        self.assertEqual(first.data["receipt"]["createdCount"], 1)
        self.assertEqual(first.data["receipt"]["updatedCount"], 0)
        person = self.participant("x@example.com")
        self.assertEqual(person.version, 1)
        self.assertEqual(group_names(person), ["Faculty"])
        self.assertFalse(person.all_groups)

        # A blank cell leaves the memberships, the flag, and the version alone.
        blank = self.import_rows("name\temail\tgroup\nX\tx@example.com\t\n")
        self.assertEqual(blank.data["receipt"]["createdCount"], 0)
        self.assertEqual(blank.data["receipt"]["updatedCount"], 1)
        person.refresh_from_db()
        self.assertEqual(person.version, 1)
        self.assertEqual(group_names(person), ["Faculty"])
        self.assertFalse(person.all_groups)

        # A new cell adds to the memberships; nothing is taken away.
        added = self.import_rows("name\temail\tgroup\nX\tx@example.com\tTeam 3\n")
        self.assertEqual(added.data["receipt"]["updatedCount"], 1)
        person.refresh_from_db()
        self.assertEqual(person.version, 2)
        self.assertEqual(person.participant_name, "X")
        self.assertEqual(group_names(person), ["Faculty", "Team 3"])
        self.assertFalse(person.all_groups)
        self.assertEqual(event_group_names(self.event), ["Faculty", "Team 3"])

        # A rename plus ALL bumps the version exactly once; ALL sets the flag
        # and keeps the explicit memberships.
        everywhere = self.import_rows("name\temail\tgroup\nX Renamed\tx@example.com\tALL\n")
        self.assertEqual(everywhere.data["receipt"]["updatedCount"], 1)
        person.refresh_from_db()
        self.assertEqual(person.version, 3)
        self.assertEqual(person.participant_name, "X Renamed")
        self.assertTrue(person.all_groups)
        self.assertEqual(group_names(person), ["Faculty", "Team 3"])

        # A cell already covered counts as an update but changes nothing, and
        # a plain name never clears the flag.
        for cell in ("ALL", "faculty, TEAM 3", ""):
            with self.subTest(cell=cell):
                again = self.import_rows(f"name\temail\tgroup\nX Renamed\tx@example.com\t{cell}\n")
                self.assertEqual(again.data["receipt"]["createdCount"], 0)
                self.assertEqual(again.data["receipt"]["updatedCount"], 1)
                person.refresh_from_db()
                self.assertEqual(person.version, 3)
                self.assertTrue(person.all_groups)
                self.assertEqual(group_names(person), ["Faculty", "Team 3"])
        self.assertEqual(event_group_names(self.event), ["Faculty", "Team 3"])
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)

    def test_importing_one_sheet_per_group_puts_the_same_person_in_every_group(self):
        faculty = self.import_rows(
            "name\temail\tgroup\nAnn\tann@example.com\tFaculty\nBen\tben@example.com\tFaculty\n"
        )
        self.assertEqual(faculty.data["receipt"]["createdCount"], 2)
        team = self.import_rows(
            "name\temail\tgroup\nAnn\tann@example.com\tTeam 3\nCid\tcid@example.com\tTeam 3\n"
        )
        self.assertEqual(team.data["receipt"]["createdCount"], 1)
        self.assertEqual(team.data["receipt"]["updatedCount"], 1)

        self.assertEqual(event_group_names(self.event), ["Faculty", "Team 3"])
        self.assertEqual(group_names(self.participant("ann@example.com")), ["Faculty", "Team 3"])
        self.assertEqual(group_names(self.participant("ben@example.com")), ["Faculty"])
        self.assertEqual(group_names(self.participant("cid@example.com")), ["Team 3"])
        roster = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200, roster.data)
        self.assertEqual(
            [(group["name"], group["count"]) for group in roster.data["stats"]["groups"]],
            [("Faculty", 2), ("Team 3", 2)],
        )
