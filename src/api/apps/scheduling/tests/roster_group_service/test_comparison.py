from apps.scheduling.services.roster_groups import (
    MAX_GROUPS_PER_CELL,
    memberships_differ,
    parse_group_cell,
    validate_group_names,
)
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.tests.roster_groups.fixtures import TOO_MANY_GROUPS, RosterGroupTestCase


class ComparisonTests(RosterGroupTestCase):
    def test_memberships_differ(self):
        one = self.add_participant("One", groups=["Alpha", "Beta"])
        everywhere = self.add_participant("Everywhere", all_groups=True)
        loose = self.add_participant("Loose")

        same = [
            (one, False, ["Alpha", "Beta"]),
            (one, False, ["Beta", "Alpha"]),
            (one, False, [" beta ", "ALPHA", "alpha"]),
            (one, False, ("Alpha", "Beta")),
            (everywhere, True, []),
            (loose, False, []),
            (loose, 0, ()),
        ]
        for participant, all_groups, names in same:
            with self.subTest(participant=participant.participant_name, names=names):
                self.assertFalse(
                    memberships_differ(participant=participant, all_groups=all_groups, names=names)
                )

        different = [
            (one, True, ["Alpha", "Beta"]),
            (one, False, ["Alpha"]),
            (one, False, ["Alpha", "Beta", "Gamma"]),
            (one, False, ["Alpha", "Bet"]),
            (one, False, []),
            (everywhere, False, []),
            (everywhere, True, ["Alpha"]),
            (loose, True, []),
            (loose, False, ["Alpha"]),
        ]
        for participant, all_groups, names in different:
            with self.subTest(participant=participant.participant_name, names=names):
                self.assertTrue(
                    memberships_differ(participant=participant, all_groups=all_groups, names=names)
                )

    def test_validate_group_names_dedupes_and_caps_the_list(self):
        self.assertEqual(validate_group_names([" A ", "a", "B", "b ", "A"]), ["A", "B"])
        self.assertEqual(validate_group_names([]), [])
        self.assertEqual(validate_group_names(("Solo",)), ["Solo"])

        self.assertEqual(MAX_GROUPS_PER_CELL, 100)
        names = [f"g{index}" for index in range(101)]
        self.assertEqual(validate_group_names(names[:100]), names[:100])
        with self.assertRaises(RosterImportError) as raised:
            validate_group_names(names)
        self.assertEqual(str(raised.exception), TOO_MANY_GROUPS)
        self.assertEqual(raised.exception.status_code, 400)
        # The cap guards the payload size, so it counts entries before deduping.
        with self.assertRaises(RosterImportError) as raised:
            validate_group_names(["Same"] * 101)
        self.assertEqual(str(raised.exception), TOO_MANY_GROUPS)

        for names, message in [
            (["A", "ALL"], "ALL is reserved for every group."),
            (["A", ""], "Group name is required."),
            (["A", None], "Group name is required."),
            (["a;b"], "Group names cannot contain ; or ,."),
            (["A", "x" * 101], "group is too long (max 100)."),
        ]:
            with self.subTest(names=names):
                with self.assertRaises(RosterImportError) as raised:
                    validate_group_names(names)
                self.assertEqual(str(raised.exception), message)

    def test_parse_group_cell_caps_distinct_names_only(self):
        names = [f"g{index}" for index in range(100)]
        self.assertEqual(parse_group_cell("; ".join(names)), (False, names))
        # ALL is a flag, not a name, so it never counts toward the cap.
        self.assertEqual(parse_group_cell("ALL; " + "; ".join(names)), (True, names))

        with self.assertRaises(RosterImportError) as raised:
            parse_group_cell("; ".join([*names, "g100"]))
        self.assertEqual(str(raised.exception), TOO_MANY_GROUPS)
        self.assertEqual(raised.exception.status_code, 400)

        # Repeated spellings collapse before the count, so 150 tokens can fit.
        tokens = [*names, *(name.upper() for name in names[:50])]
        self.assertEqual(len(tokens), 150)
        self.assertEqual(parse_group_cell("; ".join(tokens)), (False, names))
