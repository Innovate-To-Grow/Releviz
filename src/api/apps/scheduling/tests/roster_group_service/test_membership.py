from apps.scheduling.models import ParticipantGroup
from apps.scheduling.services.roster_groups import (
    add_memberships,
    add_participant_groups,
    remove_participant_groups,
    set_participant_groups,
    update_memberships,
)
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase


class MembershipTests(RosterGroupTestCase):
    def test_remove_participant_groups(self):
        one = self.add_participant("One", groups=["Alpha", "Beta"])

        for names in [["Nope"], [""], [None], ["  "], [], ["Nope", None, ""]]:
            with self.subTest(names=names):
                self.assertFalse(remove_participant_groups(participant=one, names=names))
        self.assertEqual(self.group_names(one), ["Alpha", "Beta"])
        # Unknown names are never turned into groups.
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)

        self.assertTrue(remove_participant_groups(participant=one, names=[" aLPHA "]))
        self.assertEqual(self.group_names(one), ["Beta"])
        self.assertFalse(remove_participant_groups(participant=one, names=["alpha"]))
        self.assertTrue(remove_participant_groups(participant=one, names=["Beta", "Nope"]))
        self.assertEqual(self.group_names(one), [])
        # The groups themselves survive; only the memberships go.
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)

    def test_add_participant_groups(self):
        one = self.add_participant("One", groups=["Alpha"])

        self.assertFalse(add_participant_groups(participant=one, names=["alpha"]))
        self.assertFalse(add_participant_groups(participant=one, names=[]))
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

        self.assertTrue(add_participant_groups(participant=one, names=["Beta", " ALPHA "]))
        self.assertEqual(self.group_names(one), ["Alpha", "Beta"])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)

        with self.assertRaises(RosterImportError) as raised:
            add_participant_groups(participant=one, names=["ALL"])
        self.assertEqual(str(raised.exception), "ALL is reserved for every group.")

    def test_set_participant_groups(self):
        one = self.add_participant("One", groups=["Alpha"], all_groups=True)

        self.assertFalse(set_participant_groups(participant=one, all_groups=True, names=["alpha"]))
        one.refresh_from_db()
        self.assertTrue(one.all_groups)
        self.assertEqual(self.group_names(one), ["Alpha"])

        self.assertTrue(set_participant_groups(participant=one, all_groups=False, names=["Alpha"]))
        one.refresh_from_db()
        self.assertFalse(one.all_groups)
        self.assertEqual(self.group_names(one), ["Alpha"])

        self.assertTrue(set_participant_groups(participant=one, all_groups=False, names=["Beta"]))
        one.refresh_from_db()
        self.assertEqual(self.group_names(one), ["Beta"])
        self.assertTrue(set_participant_groups(participant=one, all_groups=False, names=[]))
        self.assertEqual(self.group_names(one), [])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)

    def test_update_memberships_with_no_participants_is_a_no_op(self):
        self.assertEqual(
            update_memberships(
                event=self.event,
                participants=[],
                replace=(True, ["Alpha"]),
                add=["Beta"],
                remove=["Gamma"],
                all_groups=True,
            ),
            set(),
        )
        self.assertEqual(
            update_memberships(event=self.event, participants=iter(())),
            set(),
        )
        # No groups are created for a selection that matched nobody.
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event).exists())

    def test_update_memberships_explicit_flag_wins_over_the_cell(self):
        one = self.add_participant("One", groups=["Alpha"], all_groups=True)
        two = self.add_participant("Two", groups=["Beta"])

        changed = update_memberships(
            event=self.event,
            participants=[one, two],
            replace=(True, ["Gamma", "Beta"]),
            add=["Delta"],
            remove=["gamma", "Nope", None, ""],
            all_groups=False,
        )

        self.assertEqual(changed, {one.pk, two.pk})
        for participant in (one, two):
            self.assertFalse(participant.all_groups)
            participant.refresh_from_db()
            self.assertFalse(participant.all_groups)
            self.assertEqual(self.group_names(participant), ["Beta", "Delta"])
        self.assertEqual(
            sorted(
                ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)
            ),
            ["Alpha", "Beta", "Delta", "Gamma"],
        )

        # The same edit again changes nobody.
        self.assertEqual(
            update_memberships(
                event=self.event,
                participants=[one, two],
                replace=(False, ["Beta", "Delta"]),
            ),
            set(),
        )

    def test_add_memberships(self):
        self.assertEqual(add_memberships(event=self.event, assignments=[]), set())
        self.assertEqual(add_memberships(event=self.event, assignments=iter(())), set())
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event).exists())

        one = self.add_participant("One", groups=["Alpha"])
        two = self.add_participant("Two")
        three = self.add_participant("Three", all_groups=True)
        four = self.add_participant("Four", groups=["Alpha"])

        changed = add_memberships(
            event=self.event,
            assignments=[
                (one, (False, ["alpha"])),
                (two, (True, ["Beta", "Alpha"])),
                (three, (False, [])),
                (four, (True, ["Gamma"])),
            ],
        )

        # A cell only widens: a name already held and an empty cell change
        # nothing, and neither clears a flag that is already set.
        self.assertEqual(changed, {two.pk, four.pk})
        self.assertEqual(self.group_names(one), ["Alpha"])
        self.assertEqual(self.group_names(two), ["Alpha", "Beta"])
        self.assertEqual(self.group_names(three), [])
        self.assertEqual(self.group_names(four), ["Alpha", "Gamma"])
        two.refresh_from_db()
        three.refresh_from_db()
        four.refresh_from_db()
        self.assertTrue(two.all_groups)
        self.assertTrue(three.all_groups)
        self.assertTrue(four.all_groups)
        self.assertEqual(
            sorted(
                ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)
            ),
            ["Alpha", "Beta", "Gamma"],
        )
        self.assertEqual(
            add_memberships(
                event=self.event,
                assignments=[
                    (one, (False, ["Alpha"])),
                    (two, (False, ["Alpha"])),
                    (three, (True, [])),
                    (four, (False, [])),
                ],
            ),
            set(),
        )
        self.assertEqual(self.group_names(two), ["Alpha", "Beta"])
        two.refresh_from_db()
        self.assertTrue(two.all_groups)
