from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Participant, ParticipantGroup
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class GroupsTests(RosterImportDatabaseEdgeCase):
    def test_commit_group_cells_all_token_case_reuse_and_rebuild_drop_groups(self):
        faculty = ParticipantGroup.objects.create(event=self.event, name="Faculty")
        existing_member = create_member("existing-all-edge@example.com")
        existing = Participant.objects.create(
            event=self.event,
            member=existing_member,
            participant_name="Existing",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        existing.groups.add(faculty)
        batch = self.preview(
            "name,email,group\n"
            "Existing,existing-all-edge@example.com,ALL\n"
            "Everyone,everyone-edge@example.com,all\n"
            "Mixed,mixed-edge@example.com,ALL; faculty; Students\n"
            "Nobody,nobody-edge@example.com,\n"
        )
        committed = self.commit(batch)
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(committed.data["receipt"]["createdCount"], 3)
        self.assertEqual(committed.data["receipt"]["updatedCount"], 1)

        # An ALL-only cell on an existing person sets the flag and keeps their
        # explicit memberships; a new person with ALL only carries the flag
        # without membership rows.
        existing.refresh_from_db()
        self.assertTrue(existing.all_groups)
        self.assertEqual(list(existing.groups.values_list("name", flat=True)), ["Faculty"])
        self.assertEqual(existing.version, 2)
        everyone = self.event.participants.get(participant_name="Everyone")
        self.assertTrue(everyone.all_groups)
        self.assertEqual(everyone.groups.count(), 0)
        self.assertEqual(everyone.version, 1)
        mixed = self.event.participants.get(participant_name="Mixed")
        self.assertTrue(mixed.all_groups)
        self.assertEqual(
            list(mixed.groups.values_list("name", flat=True)),
            ["Faculty", "Students"],
        )
        nobody = self.event.participants.get(participant_name="Nobody")
        self.assertFalse(nobody.all_groups)
        self.assertEqual(nobody.groups.count(), 0)
        # "faculty" reused the existing "Faculty" row; only Students was created.
        self.assertEqual(
            list(self.event.participant_groups.values_list("name", flat=True)),
            ["Faculty", "Students"],
        )
        self.assertEqual(self.event.participant_groups.get(name="Faculty").pk, faculty.pk)

        roster = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200)
        students = self.event.participant_groups.get(name="Students")
        # ALL people count in every group; the ungrouped row closes the list.
        self.assertEqual(
            roster.data["stats"]["groups"],
            [
                {"id": faculty.pk, "name": "Faculty", "count": 3, "weight": 1.0, "included": True},
                {
                    "id": students.pk,
                    "name": "Students",
                    "count": 3,
                    "weight": 1.0,
                    "included": True,
                },
                {"id": None, "name": "", "count": 1, "weight": 1.0, "included": True},
            ],
        )
        by_name = {row["name"]: row for row in roster.data["participants"]}
        self.assertEqual(by_name["Existing"]["group"], "ALL; Faculty")
        self.assertEqual(by_name["Existing"]["groups"], [{"id": faculty.pk, "name": "Faculty"}])
        self.assertTrue(by_name["Existing"]["allGroups"])
        self.assertEqual(by_name["Mixed"]["group"], "ALL; Faculty; Students")
        self.assertEqual(
            by_name["Mixed"]["groups"],
            [{"id": faculty.pk, "name": "Faculty"}, {"id": students.pk, "name": "Students"}],
        )
        self.assertEqual(by_name["Nobody"]["group"], "")
        self.assertFalse(by_name["Nobody"]["allGroups"])

        # Rebuild replaces the roster and drops every group, empty or not.
        ParticipantGroup.objects.create(event=self.event, name="Empty")
        rebuild = self.preview("name,email,group\nFresh,fresh-rebuild-edge@example.com,Alumni")
        rebuilt = self.commit(rebuild, mode="rebuild", confirmationCode=self.event.code)
        self.assertEqual(rebuilt.status_code, 201, rebuilt.data)
        self.assertEqual(
            list(self.event.participant_groups.values_list("name", flat=True)),
            ["Alumni"],
        )
        self.assertFalse(ParticipantGroup.objects.filter(pk__in=[faculty.pk, students.pk]).exists())
        fresh = self.event.participants.get()
        self.assertEqual(list(fresh.groups.values_list("name", flat=True)), ["Alumni"])
