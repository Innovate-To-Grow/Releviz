import uuid

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, ParticipantGroup, Weight
from apps.scheduling.services.roster_groups import ensure_groups
from apps.scheduling.tests.roster_people.fixtures import RosterPeopleTestCase


class GroupInclusionTests(RosterPeopleTestCase):
    def setUp(self):
        super().setUp()
        self.ada = self.add_person("Ada", "ada@example.com")
        self.bob = self.add_person("Bob", "bob@example.com")
        self.cy = self.add_person("Cy", "cy@example.com")
        self.dee = self.add_person("Dee", "dee@example.com")
        self.team1, self.team2 = ensure_groups(event=self.event, names=["Team 1", "Team 2"])
        self.ada.groups.add(self.team1)
        self.bob.groups.add(self.team1, self.team2)
        self.cy.groups.add(self.team2)
        Participant.objects.filter(pk=self.dee.pk).update(all_groups=True)

    def include_only(self, group_id, *, code=None):
        return self.client.post(
            f"/events/roster/groups/{group_id}/include-only?code={code or self.event.code}",
            {},
            format="json",
        )

    def included(self):
        return {row["name"]: row["included"] for row in self.roster()["participants"]}

    def test_including_only_one_group_leaves_everyone_else_out(self):
        Weight.objects.create(event=self.event, participant=self.cy, weight=0.4)
        revision = Event.objects.get(pk=self.event.pk).results_revision
        versions = {
            participant.pk: Participant.objects.get(pk=participant.pk).version
            for participant in (self.ada, self.bob, self.cy, self.dee)
        }

        response = self.include_only(self.team1.pk)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["includedCount"], 3)
        self.assertEqual(response.data["updatedCount"], 1)
        self.assertEqual(response.data["resultsRevision"], revision + 1)
        self.assertEqual(self.included(), {"Ada": True, "Bob": True, "Cy": False, "Dee": True})
        # Weights are kept, so including Cy again restores the earlier results.
        self.assertEqual(Weight.objects.get(participant=self.cy).weight, 0.4)
        groups = {entry["name"]: entry for entry in response.data["groups"]}
        self.assertTrue(groups["Team 1"]["included"])
        self.assertIsNone(groups["Team 2"]["included"])
        self.assertEqual(Participant.objects.get(pk=self.cy.pk).version, versions[self.cy.pk] + 1)
        self.assertEqual(Participant.objects.get(pk=self.ada.pk).version, versions[self.ada.pk])

        switched = self.include_only(self.team2.pk)

        self.assertEqual(switched.data["updatedCount"], 2)
        self.assertEqual(self.included(), {"Ada": False, "Bob": True, "Cy": True, "Dee": True})

        again = self.include_only(self.team2.pk)

        self.assertEqual(again.data["updatedCount"], 0)
        self.assertEqual(again.data["resultsRevision"], switched.data["resultsRevision"])

    def test_people_without_a_group_are_left_out_too(self):
        loner = self.add_person("Loner", "loner@example.com")

        response = self.include_only(self.team2.pk)

        self.assertEqual(response.data["updatedCount"], 2)
        self.assertEqual(
            self.included(),
            {"Ada": False, "Bob": True, "Cy": True, "Dee": True, "Loner": False},
        )
        self.assertFalse(Weight.objects.get(participant=loner).included)

    def test_group_stats_report_the_shared_included_flag(self):
        self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "participantIds": [str(self.cy.pk)],
                "updates": {"included": False},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        empty = ParticipantGroup.objects.create(event=self.event, name="Team 3")

        groups = {entry["name"]: entry for entry in self.roster()["stats"]["groups"]}

        self.assertTrue(groups["Team 1"]["included"])
        self.assertIsNone(groups["Team 2"]["included"])
        # Only Dee (every group) counts in the new group.
        self.assertEqual(groups[empty.name]["count"], 1)
        self.assertTrue(groups[empty.name]["included"])

    def test_include_only_guards(self):
        self.assertEqual(self.include_only(999999).status_code, 404)
        self.assertEqual(self.include_only(self.team1.pk, code="MISSING1").status_code, 404)

        outsider = create_member("outsider@example.com", "Out", "Sider")
        self.authenticate(outsider)
        self.assertEqual(self.include_only(self.team1.pk).status_code, 403)

        self.authenticate(self.organizer)
        Event.objects.filter(pk=self.event.pk).update(status=Event.Status.CLOSED)
        self.assertEqual(self.include_only(self.team1.pk).status_code, 409)
        self.assertFalse(Weight.objects.filter(event=self.event).exists())
