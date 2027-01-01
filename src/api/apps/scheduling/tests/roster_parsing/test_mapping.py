from django.test import SimpleTestCase

from apps.scheduling.models import RosterImportRow
from apps.scheduling.services import roster_imports
from apps.scheduling.services.import_rows.duplicates import apply_duplicate_rules
from apps.scheduling.services.import_rows.validation import (
    normalize_group_cell,
    validate_identity_fields,
    validate_phone,
)
from apps.scheduling.services.invitations import OrganizerAddresses


class MappingTests(SimpleTestCase):
    def test_mapping_defaults_boolean_and_identity_validation_errors(self):
        headers = ["Name", "Email", "Email"]
        self.assertEqual(roster_imports.mapping.mapping_index("1", headers, "email"), 1)
        self.assertEqual(roster_imports.mapping.mapping_index(0, headers, "name"), 0)
        for value in (True, object(), -1, 99):
            with self.subTest(value=value), self.assertRaises(roster_imports.RosterImportError):
                roster_imports.mapping.mapping_index(value, headers, "name")
        with self.assertRaisesMessage(roster_imports.RosterImportError, "exactly one header"):
            roster_imports.mapping.mapping_index("Email", headers, "email")

        self.assertEqual(
            roster_imports.mapping.parse_defaults(None),
            {"group": "", "weight": 1.0, "included": True},
        )
        self.assertEqual(
            roster_imports.mapping.parse_defaults(
                {"groupName": " Faculty ", "weight": "0.4", "included": 0}
            ),
            {"group": "Faculty", "weight": 0.4, "included": False},
        )
        # A default cell is stored in its canonical spelling: the ALL token
        # first, then the names deduplicated case-insensitively.
        self.assertEqual(
            roster_imports.mapping.parse_defaults({"group": " all ; Faculty ; faculty ; "})[
                "group"
            ],
            "ALL; Faculty",
        )
        self.assertEqual(roster_imports.mapping.parse_defaults({"group": None})["group"], "")
        for defaults, message in [
            ([], "object"),
            ({"group": "x" * 101}, "defaults.group is too long (max 100)."),
            ({"group": "A; " + "x" * 101}, "defaults.group is too long (max 100)."),
            ({"weight": "bad"}, "between 0 and 1"),
            ({"weight": 2}, "between 0 and 1"),
            ({"included": "sometimes"}, "true or false"),
        ]:
            with (
                self.subTest(defaults=defaults),
                self.assertRaisesMessage(roster_imports.RosterImportError, message),
            ):
                roster_imports.mapping.parse_defaults(defaults)

        for value in (True, 1, "YES", "included"):
            self.assertTrue(roster_imports.mapping.parse_included(value))
        for value in (False, 0, "NO", "excluded"):
            self.assertFalse(roster_imports.mapping.parse_included(value))
        with self.assertRaisesMessage(roster_imports.RosterImportError, "true or false"):
            roster_imports.mapping.parse_included("maybe")

        self.assertEqual(
            validate_identity_fields("", "", ""),
            ["name is required.", "email is required."],
        )
        addresses = OrganizerAddresses(
            owned=frozenset({"me@example.com", "alias@example.com"}),
            verified=frozenset({"me@example.com"}),
            default="me@example.com",
        )
        for email, expected in (
            ("", []),
            ("me@example.com", []),
            (
                "alias@example.com",
                [
                    "Verify this address on your account before using it for someone "
                    "without an email."
                ],
            ),
            ("other@example.com", []),
        ):
            with self.subTest(email=email):
                self.assertEqual(
                    validate_identity_fields("Name", email, "", addresses=addresses),
                    expected,
                )
        # Without an address to file them under, blank emails never pair up.
        blanks = [
            RosterImportRow(name="Same", email="", selected=True),
            RosterImportRow(name="Same", email="", selected=True),
        ]
        apply_duplicate_rules(blanks)
        self.assertEqual(
            [row.duplicate_status for row in blanks],
            [RosterImportRow.DuplicateStatus.UNIQUE] * 2,
        )
        apply_duplicate_rules(blanks, addresses)
        self.assertEqual(
            [row.duplicate_status for row in blanks],
            [RosterImportRow.DuplicateStatus.UNIQUE, RosterImportRow.DuplicateStatus.IDENTICAL],
        )
        errors = validate_identity_fields(
            "n" * 101,
            "e" * 255,
            "g" * 101,
        )
        self.assertIn("name is too long (max 100).", errors)
        self.assertIn("email is too long (max 254).", errors)
        self.assertIn("group is too long (max 100).", errors)
        # The limit applies per name inside a multi-group cell.
        self.assertEqual(
            validate_identity_fields("Name", "name@example.com", "Short; " + "g" * 101),
            ["group is too long (max 100)."],
        )
        self.assertEqual(
            validate_identity_fields("Name", "name@example.com", "ALL; Faculty; Students"),
            [],
        )
        self.assertEqual(
            validate_identity_fields("Name", "not-an-email", ""),
            ["email is invalid."],
        )
        for phone, expected in [
            ("", []),
            ("+1 (555) 010-2000", []),
            ("555.010.2000", []),
            ("12345", ["phone is invalid."]),
            ("555-CALL-NOW", ["phone is invalid."]),
            ("1" * 33, ["phone is too long (max 32)."]),
            ("x" * 33, ["phone is too long (max 32)."]),
        ]:
            with self.subTest(phone=phone):
                self.assertEqual(validate_phone(phone), expected)

        # Cells are stored canonically; one that does not parse is kept as
        # typed so the organizer sees it next to the reported error.
        self.assertEqual(normalize_group_cell(None), "")
        self.assertEqual(normalize_group_cell("   "), "")
        self.assertEqual(normalize_group_cell(" b ; ; a ; B ; all "), "ALL; b; a")
        self.assertEqual(normalize_group_cell(" " + "x" * 101 + " "), "x" * 101)
