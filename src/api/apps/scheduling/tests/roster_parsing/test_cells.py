from datetime import date, datetime, time
from decimal import Decimal

from django.test import SimpleTestCase

from apps.scheduling.services import roster_imports


class _Cell:
    def __init__(self, value, data_type=""):
        self.value = value
        self.data_type = data_type


class CellsTests(SimpleTestCase):
    def test_cell_normalization_and_mapping_helpers_cover_supported_types(self):
        self.assertEqual(roster_imports.parsing._trim_row([1, "", None]), [1])
        self.assertEqual(
            roster_imports.parsing._serialized_cell(_Cell("SUM(A1)", "f")), {"formula": "SUM(A1)"}
        )
        self.assertEqual(roster_imports.parsing._serialized_cell(_Cell(None)), "")
        self.assertEqual(
            roster_imports.parsing._serialized_cell(_Cell(date(2026, 8, 5))), "2026-08-05"
        )
        self.assertEqual(roster_imports.parsing._serialized_cell(_Cell(time(9, 30))), "09:30:00")
        self.assertEqual(
            roster_imports.parsing._serialized_cell(_Cell(datetime(2026, 8, 5, 9, 30))),
            "2026-08-05T09:30:00",
        )
        self.assertEqual(roster_imports.parsing._serialized_cell(_Cell(Decimal("0.25"))), 0.25)
        self.assertEqual(roster_imports.parsing._serialized_cell(_Cell(True)), True)
        self.assertEqual(
            roster_imports.parsing._serialized_cell(_Cell(object())), str(_Cell(object()).value)
        )

        self.assertEqual(roster_imports.mapping.display_cell({"formula": "A1"}), "=A1")
        self.assertEqual(roster_imports.mapping.display_cell(None), "")
        self.assertEqual(roster_imports.mapping.display_cell(True), "true")
        self.assertEqual(roster_imports.mapping.display_cell(False), "false")
        self.assertEqual(
            roster_imports.mapping._canonical_header(" Email_Address "), "email address"
        )
        self.assertEqual(
            roster_imports.mapping.auto_mapping(["Participant Name", "E-mail", "Team", "Priority"]),
            {"name": 0, "email": 1, "group": 2, "weight": 3},
        )
        for header in ("Phone", "Phone_Number", "Mobile", "Cell", "Telephone"):
            with self.subTest(header=header):
                self.assertEqual(
                    roster_imports.mapping.auto_mapping(["Name", "Email", header]),
                    {"name": 0, "email": 1, "phone": 2},
                )
        metadata = roster_imports.mapping.worksheet_metadata(
            [
                {"worksheet": "Sheet", "row_number": 3, "raw_values": ["A", "B"]},
                {"worksheet": "Sheet", "row_number": 1, "raw_values": ["name"]},
            ]
        )
        self.assertEqual(metadata[0]["defaultHeaderRow"], 1)
        self.assertEqual(metadata[0]["columnCount"], 2)
