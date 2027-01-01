import uuid

from apps.scheduling.models import ParticipantGroup
from apps.scheduling.services.roster_groups import (
    format_group_cell,
    parse_group_cell,
    validate_group_name,
)
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase


class CellFormatTests(RosterGroupTestCase):
    def test_parse_group_cell(self):
        cases = [
            (None, (False, [])),
            ("", (False, [])),
            ("  ", (False, [])),
            (" ; ", (False, [])),
            ("ALL", (True, [])),
            ("all; a", (True, ["a"])),
            ("a;b", (False, ["a", "b"])),
            ("a; A; b", (False, ["a", "b"])),
            ("ALL; a", (True, ["a"])),
            (" a ;; ALL ; b ; All ", (True, ["a", "b"])),
            # A comma separates names just like a semicolon, in any mix.
            ("Faculty, Team 3", (False, ["Faculty", "Team 3"])),
            ("A; B, C", (False, ["A", "B", "C"])),
            (" , ", (False, [])),
            ("all, a,; A ,b", (True, ["a", "b"])),
        ]
        for cell, expected in cases:
            with self.subTest(cell=cell):
                self.assertEqual(parse_group_cell(cell), expected)

        with self.assertRaises(RosterImportError) as raised:
            parse_group_cell("a; " + "x" * 101)
        self.assertEqual(str(raised.exception), "group is too long (max 100).")
        self.assertEqual(raised.exception.status_code, 400)
        self.assertEqual(parse_group_cell("x" * 100), (False, ["x" * 100]))

    def test_parse_group_cell_rejects_values_that_are_not_strings(self):
        # A JSON list or number must not be stringified into a group name.
        for value in (["A"], {"name": "A"}, 5, True):
            with self.subTest(value=value):
                with self.assertRaises(RosterImportError) as raised:
                    parse_group_cell(value)
                self.assertEqual(str(raised.exception), "group must be a string.")

        person = self.add_participant("Typed")
        response = self.client.patch(
            f"/events/roster/{person.pk}?code={self.event.code}",
            {"expectedVersion": person.version, "group": ["A"]},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["error"], "group must be a string.")
        bulk = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "participantIds": [str(person.pk)],
                "updates": {"group": 5},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(bulk.status_code, 400)
        self.assertEqual(bulk.data["error"], "group must be a string.")
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event).exists())

    def test_format_group_cell(self):
        self.assertEqual(format_group_cell(True, []), "ALL")
        self.assertEqual(format_group_cell(True, ["A", "B"]), "ALL; A; B")
        self.assertEqual(format_group_cell(False, ["A"]), "A")
        self.assertEqual(format_group_cell(False, []), "")
        self.assertEqual(format_group_cell(False, ("A", "B")), "A; B")

    def test_validate_group_name(self):
        self.assertEqual(validate_group_name("  Staff  "), "Staff")
        self.assertEqual(validate_group_name("x" * 100), "x" * 100)
        cases = [
            (None, "Group name is required."),
            ("", "Group name is required."),
            ("   ", "Group name is required."),
            ("ALL", "ALL is reserved for every group."),
            ("all", "ALL is reserved for every group."),
            ("a;b", "Group names cannot contain ; or ,."),
            (";", "Group names cannot contain ; or ,."),
            ("a,b", "Group names cannot contain ; or ,."),
            (",", "Group names cannot contain ; or ,."),
            ("x" * 101, "group is too long (max 100)."),
        ]
        for name, message in cases:
            with self.subTest(name=name):
                with self.assertRaises(RosterImportError) as raised:
                    validate_group_name(name)
                self.assertEqual(str(raised.exception), message)
                self.assertEqual(raised.exception.status_code, 400)
