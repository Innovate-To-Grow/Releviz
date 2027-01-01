from apps.scheduling.models import ParticipantGroup
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase


class ParticipantUpdateGroupNameTests(RosterGroupTestCase):
    def update_url(self, participant):
        return (
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={participant.member_id}"
        )

    def test_organizer_sets_a_group_cell(self):
        one = self.add_participant("One", groups=["Old"])

        response = self.client.put(self.update_url(one), {"groupName": "ALL; A"}, format="json")

        self.assertEqual(response.status_code, 200)
        a = ParticipantGroup.objects.get(event=self.event, name="A")
        participant = response.data["participant"]
        self.assertEqual(participant["group_name"], "ALL; A")
        self.assertEqual(participant["groups"], [{"id": a.pk, "name": "A"}])
        self.assertTrue(participant["allGroups"])
        self.assertEqual(participant["version"], 2)
        one.refresh_from_db()
        self.assertTrue(one.all_groups)
        self.assertEqual(self.group_names(one), ["A"])
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 1)

        again = self.client.put(self.update_url(one), {"groupName": "all; a"}, format="json")
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.data["participant"]["version"], 2)

        cleared = self.client.put(self.update_url(one), {"groupName": ""}, format="json")
        self.assertEqual(cleared.status_code, 200)
        self.assertIsNone(cleared.data["participant"]["group_name"])
        self.assertEqual(cleared.data["participant"]["groups"], [])
        self.assertFalse(cleared.data["participant"]["allGroups"])
        self.assertEqual(cleared.data["participant"]["version"], 3)

    def test_invalid_cell_and_non_organizer(self):
        one = self.add_participant("One", groups=["A"])

        invalid = self.client.put(self.update_url(one), {"groupName": "x" * 101}, format="json")
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.data, {"error": "group is too long (max 100)."})

        self.authenticate(one.member)
        forbidden = self.client.put(self.update_url(one), {"groupName": "B"}, format="json")
        self.assertEqual(forbidden.status_code, 403)
        self.assertEqual(forbidden.data["errorCode"], "participant_update_forbidden")
        self.assertEqual(self.group_names(one), ["A"])
        one.refresh_from_db()
        self.assertEqual(one.version, 1)
