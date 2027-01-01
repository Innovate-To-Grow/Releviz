from apps.authn.tests.support.members import create_member
from apps.scheduling.models import ParticipantGroup
from apps.scheduling.tests.roster_group_imports.fixtures import (
    GROUP_TOO_LONG,
    LONG_TOKEN,
    ParticipantUpdateGroupCase,
    event_group_names,
    group_names,
)


class UpdateTests(ParticipantUpdateGroupCase):
    def test_group_cell_creates_groups_and_bumps_the_version_once_per_change(self):
        updated = self.put({"groupName": " ALL; A ; b "})
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertIn("no-store", updated["Cache-Control"])
        self.assertEqual(event_group_names(self.event), ["A", "b"])
        group_a = ParticipantGroup.objects.get(event=self.event, name="A")
        group_b = ParticipantGroup.objects.get(event=self.event, name="b")
        payload = updated.data["participant"]
        self.assertEqual(payload["group_name"], "ALL; A; b")
        self.assertEqual(
            payload["groups"],
            [{"id": group_a.pk, "name": "A"}, {"id": group_b.pk, "name": "b"}],
        )
        self.assertTrue(payload["allGroups"])
        self.assertEqual(payload["version"], 2)
        self.assertEqual(payload["accountAccess"], "temporary")
        self.assertEqual(payload["email"], "temp@example.com")
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.version, 2)
        self.assertTrue(self.temporary.all_groups)
        self.assertEqual(group_names(self.temporary), ["A", "b"])
        self.assert_results_revision_unchanged()

        # The same cell again is a no-op: no version bump, same payload.
        repeated = self.put({"groupName": "ALL; A; b"})
        self.assertEqual(repeated.status_code, 200, repeated.data)
        self.assertEqual(repeated.data["participant"]["version"], 2)
        self.assertEqual(repeated.data["participant"]["group_name"], "ALL; A; b")
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.version, 2)
        self.assertEqual(event_group_names(self.event), ["A", "b"])

        # A blank cell clears the memberships and the flag; the groups stay.
        cleared = self.put({"groupName": ""})
        self.assertEqual(cleared.status_code, 200, cleared.data)
        self.assertIsNone(cleared.data["participant"]["group_name"])
        self.assertEqual(cleared.data["participant"]["groups"], [])
        self.assertFalse(cleared.data["participant"]["allGroups"])
        self.assertEqual(cleared.data["participant"]["version"], 3)
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.version, 3)
        self.assertFalse(self.temporary.all_groups)
        self.assertEqual(group_names(self.temporary), [])
        self.assertEqual(event_group_names(self.event), ["A", "b"])
        self.assert_results_revision_unchanged()

    def test_invalid_group_cell_is_rejected_before_anything_changes(self):
        rejected = self.put({"groupName": LONG_TOKEN})
        self.assertEqual(rejected.status_code, 400)
        self.assertEqual(rejected.data, {"error": GROUP_TOO_LONG})
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.version, 1)
        self.assertEqual(event_group_names(self.event), [])
        self.assert_results_revision_unchanged()

    def test_only_the_organizer_can_set_groups(self):
        member = create_member("self@example.com", "Self", "Person")
        self.import_rows("name\temail\nSelf Person\tself@example.com\n")
        self.event.refresh_from_db()
        self.initial_revision = self.event.results_revision
        full = self.participant("self@example.com")
        self.assertEqual(full.member_id, member.pk)

        # The organizer may group a full account: membership is roster
        # metadata, not a response edit.
        grouped = self.put({"groupName": "A"}, participant=full)
        self.assertEqual(grouped.status_code, 200, grouped.data)
        self.assertEqual(grouped.data["participant"]["group_name"], "A")
        self.assertEqual(grouped.data["participant"]["version"], 2)

        self.authenticate(member)
        forbidden = self.put({"groupName": "B"}, participant=full)
        self.assertEqual(forbidden.status_code, 403)
        self.assertEqual(
            forbidden.data,
            {
                "error": "Only the organizer can update participant groups",
                "errorCode": "participant_update_forbidden",
            },
        )
        full.refresh_from_db()
        self.assertEqual(full.version, 2)
        self.assertEqual(group_names(full), ["A"])
        self.assertEqual(event_group_names(self.event), ["A"])
        self.assert_results_revision_unchanged()

    def test_group_and_sort_order_together_bump_the_version_once(self):
        updated = self.put({"groupName": "A", "sortOrder": 2})
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["participant"]["group_name"], "A")
        self.assertEqual(updated.data["participant"]["sort_order"], 2)
        self.assertEqual(updated.data["participant"]["version"], 2)
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.version, 2)
        self.assertEqual(self.temporary.sort_order, 2)
        self.assertEqual(group_names(self.temporary), ["A"])
        self.assert_results_revision_unchanged()

    def test_group_and_name_together_bump_the_version_once(self):
        updated = self.put({"name": "New", "groupName": "Z", "expectedVersion": 1})
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["participant"]["name"], "New")
        self.assertEqual(updated.data["participant"]["group_name"], "Z")
        self.assertEqual(updated.data["participant"]["version"], 2)
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.participant_name, "New")
        self.assertEqual(self.temporary.version, 2)
        self.assertEqual(group_names(self.temporary), ["Z"])
        self.assertEqual(event_group_names(self.event), ["Z"])
        self.assert_results_revision_unchanged()
