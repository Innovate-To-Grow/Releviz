from types import SimpleNamespace
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase

from apps.scheduling.models import RosterImportRow
from apps.scheduling.services import roster_imports
from apps.scheduling.services.import_rows.duplicates import apply_duplicate_rules


class NormalizationTests(SimpleTestCase):
    def test_source_selection_and_upload_validation(self):
        oversized = SimpleNamespace(size=3, name="roster.csv", read=lambda _size: b"abc")
        with (
            patch.object(roster_imports.parsing, "MAX_UPLOAD_BYTES", 2),
            self.assertRaisesMessage(roster_imports.RosterImportError, "5 MiB"),
        ):
            roster_imports.parse_roster_source(uploaded_file=oversized)

        deceptive = SimpleNamespace(size=0, name="roster.csv", read=lambda _size: b"abc")
        with (
            patch.object(roster_imports.parsing, "MAX_UPLOAD_BYTES", 2),
            self.assertRaisesMessage(roster_imports.RosterImportError, "5 MiB"),
        ):
            roster_imports.parse_roster_source(uploaded_file=deceptive)

        csv_upload = SimpleUploadedFile("people.csv", b"name,email\nA,a@example.com")
        source, label, rows = roster_imports.parse_roster_source(uploaded_file=csv_upload)
        self.assertEqual((source, label, rows[0]["worksheet"]), ("csv", "upload.csv", "CSV"))

        for filename, message in [("legacy.xls", "Legacy .xls"), ("people.txt", "csv or .xlsx")]:
            with (
                self.subTest(filename=filename),
                self.assertRaisesMessage(roster_imports.RosterImportError, message),
            ):
                roster_imports.parse_roster_source(
                    uploaded_file=SimpleUploadedFile(filename, b"anything")
                )
        with self.assertRaisesMessage(roster_imports.RosterImportError, "sourceType"):
            roster_imports.parse_roster_source(pasted_text="a", requested_source="csv")
        with self.assertRaisesMessage(roster_imports.RosterImportError, "pastedText"):
            roster_imports.parse_roster_source(pasted_text=" ")

    def test_row_normalization_and_duplicate_reconciliation(self):
        row = RosterImportRow(
            raw_values=[{"formula": "NAME"}, "=EMAIL", {"formula": "GROUP"}, "2", "maybe"]
        )
        roster_imports.normalization._normalize_row(
            row,
            {"name": 0, "email": 1, "group": 2, "weight": 3, "included": 4},
            {"group": "", "weight": 0.5, "included": False},
        )
        self.assertTrue(row.selected)
        self.assertIn("name cannot contain a formula.", row.validation_errors)
        self.assertIn("email cannot contain a formula.", row.validation_errors)
        self.assertIn("group cannot contain a formula.", row.validation_errors)
        self.assertIn("weight must be between 0 and 1.", row.validation_errors)
        self.assertIn("included must be true or false.", row.validation_errors)

        missing = RosterImportRow(raw_values=[])
        roster_imports.normalization._normalize_row(
            missing, {}, {"group": "", "weight": 1, "included": True}
        )
        self.assertIn("Map a name column.", missing.validation_errors)
        self.assertIn("Map an email column.", missing.validation_errors)
        self.assertEqual(missing.group_name, "")

        # Without a mapped group column the default cell applies, canonically.
        defaulted = RosterImportRow(raw_values=["Name", "default-group@example.com"])
        roster_imports.normalization._normalize_row(
            defaulted,
            {"name": 0, "email": 1},
            {"group": "faculty; ALL; Faculty", "weight": 1, "included": True},
        )
        self.assertEqual(defaulted.group_name, "ALL; faculty")
        self.assertEqual(defaulted.validation_errors, [])
        # A mapped cell wins over the default and keeps the first spelling.
        mapped = RosterImportRow(raw_values=["Name", "mapped-group@example.com", " B ; a; b "])
        roster_imports.normalization._normalize_row(
            mapped,
            {"name": 0, "email": 1, "group": 2},
            {"group": "Ignored", "weight": 1, "included": True},
        )
        self.assertEqual(mapped.group_name, "B; a")
        # An unparseable cell is kept as typed next to its error.
        too_long = RosterImportRow(raw_values=["Name", "long-group@example.com", "x" * 101])
        roster_imports.normalization._normalize_row(
            too_long,
            {"name": 0, "email": 1, "group": 2},
            {"group": "", "weight": 1, "included": True},
        )
        self.assertEqual(too_long.group_name, "x" * 101)
        self.assertEqual(too_long.validation_errors, ["group is too long (max 100)."])

        first = RosterImportRow(
            name="A",
            email="same@example.com",
            selected=True,
            validation_errors=[],
            duplicate_status=RosterImportRow.DuplicateStatus.CONFLICT,
        )
        second = RosterImportRow(
            name="B",
            email="same@example.com",
            selected=False,
            validation_errors=["Conflicting duplicate email."],
            duplicate_status=RosterImportRow.DuplicateStatus.CONFLICT,
        )
        apply_duplicate_rules([first, second])
        self.assertEqual(first.duplicate_status, RosterImportRow.DuplicateStatus.UNIQUE)
        self.assertEqual(second.duplicate_status, RosterImportRow.DuplicateStatus.UNIQUE)
        self.assertEqual(second.validation_errors, [])
        self.assertEqual(
            roster_imports.normalization.active_rows(SimpleNamespace(selected_worksheet="")), []
        )

        formula_options = RosterImportRow(
            raw_values=["Name", "name@example.com", {"formula": "WEIGHT"}, "=INCLUDED"]
        )
        roster_imports.normalization._normalize_row(
            formula_options,
            {"name": 0, "email": 1, "weight": 2, "included": 3},
            {"group": "", "weight": 1, "included": True},
        )
        self.assertIn("weight cannot contain a formula.", formula_options.validation_errors)
        self.assertIn("included cannot contain a formula.", formula_options.validation_errors)
        self.assertEqual(formula_options.phone, "")

        formula_phone = RosterImportRow(
            raw_values=["Name", "name@example.com", {"formula": "PHONE"}]
        )
        roster_imports.normalization._normalize_row(
            formula_phone,
            {"name": 0, "email": 1, "phone": 2},
            {"group": "", "weight": 1, "included": True},
        )
        self.assertEqual(formula_phone.validation_errors, ["phone cannot contain a formula."])
        self.assertEqual(formula_phone.phone, "")
        long_phone = RosterImportRow(raw_values=["Name", "name@example.com", "1" * 33])
        roster_imports.normalization._normalize_row(
            long_phone,
            {"name": 0, "email": 1, "phone": 2},
            {"group": "", "weight": 1, "included": True},
        )
        self.assertEqual(long_phone.validation_errors, ["phone is too long (max 32)."])
        self.assertEqual(long_phone.phone, "1" * 32)

        same_phone = [
            RosterImportRow(name="A", email="dup@example.com", phone="555-010-1000", selected=True),
            RosterImportRow(name="A", email="dup@example.com", phone="555-010-1000", selected=True),
        ]
        apply_duplicate_rules(same_phone)
        self.assertEqual(same_phone[1].duplicate_status, RosterImportRow.DuplicateStatus.IDENTICAL)
        self.assertFalse(same_phone[1].selected)
        other_phone = [
            RosterImportRow(name="A", email="dup@example.com", phone="555-010-1000", selected=True),
            RosterImportRow(name="A", email="dup@example.com", phone="555-010-2000", selected=True),
        ]
        apply_duplicate_rules(other_phone)
        self.assertEqual(
            [row.duplicate_status for row in other_phone],
            [RosterImportRow.DuplicateStatus.CONFLICT] * 2,
        )

        tail = RosterImportRow(name="Tail", email="tail@example.com", selected=True)
        second.duplicate_status = RosterImportRow.DuplicateStatus.UNIQUE
        apply_duplicate_rules([second, tail])
        self.assertEqual(second.duplicate_status, RosterImportRow.DuplicateStatus.UNIQUE)
