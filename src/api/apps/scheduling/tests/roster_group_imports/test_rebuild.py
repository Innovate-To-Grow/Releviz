from apps.scheduling.models import Participant, ParticipantGroup
from apps.scheduling.tests.roster_group_imports.fixtures import (
    RosterGroupImportTestCase,
    event_group_names,
    group_names,
)


class RebuildTests(RosterGroupImportTestCase):
    def test_rebuild_drops_every_group_and_rebuilds_memberships_from_the_rows(self):
        self.import_rows("name\temail\tgroup\nP1\tp1@example.com\tA; B\nP2\tp2@example.com\tC\n")
        self.assertEqual(event_group_names(self.event), ["A", "B", "C"])
        old_participant_ids = list(
            Participant.objects.filter(event=self.event).values_list("pk", flat=True)
        )
        old_group_ids = list(self.event.participant_groups.values_list("pk", flat=True))
        through = Participant.groups.through
        self.assertEqual(through.objects.filter(participant_id__in=old_participant_ids).count(), 3)

        rebuilt = self.import_rows(
            "name\temail\tgroup\nP2\tp2@example.com\tD\nP3\tp3@example.com\tALL\n",
            mode="rebuild",
            confirmation=self.event.code,
        )
        self.assertEqual(rebuilt.data["receipt"]["mode"], "rebuild")
        self.assertEqual(rebuilt.data["receipt"]["createdCount"], 2)
        self.assertEqual(rebuilt.data["receipt"]["updatedCount"], 0)

        self.assertEqual(event_group_names(self.event), ["D"])
        self.assertFalse(ParticipantGroup.objects.filter(pk__in=old_group_ids).exists())
        self.assertFalse(Participant.objects.filter(pk__in=old_participant_ids).exists())
        self.assertEqual(through.objects.filter(participant_id__in=old_participant_ids).count(), 0)
        self.assertEqual(through.objects.filter(participantgroup_id__in=old_group_ids).count(), 0)
        self.assertEqual(
            sorted(
                Participant.objects.filter(event=self.event).values_list(
                    "participant_name", flat=True
                )
            ),
            ["P2", "P3"],
        )
        second = self.participant("p2@example.com")
        third = self.participant("p3@example.com")
        self.assertEqual(group_names(second), ["D"])
        self.assertFalse(second.all_groups)
        self.assertEqual(group_names(third), [])
        self.assertTrue(third.all_groups)
        self.assertEqual(through.objects.filter(participantgroup__event=self.event).count(), 1)

        group = ParticipantGroup.objects.get(event=self.event)
        roster = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200, roster.data)
        self.assertEqual(
            roster.data["stats"]["groups"],
            [{"id": group.pk, "name": "D", "count": 2, "weight": 1.0, "included": True}],
        )
