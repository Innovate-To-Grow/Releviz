import io
import zipfile
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase
from openpyxl import Workbook

from apps.scheduling.services import roster_imports
from apps.scheduling.tests.roster_parsing.test_cells import _Cell


class XlsxTests(SimpleTestCase):
    def test_xlsx_parser_rejects_invalid_encrypted_unreadable_empty_and_bounds(self):
        with self.assertRaisesMessage(roster_imports.RosterImportError, "valid .xlsx"):
            roster_imports.parsing._parse_xlsx(b"not a zip")

        fake_archive = MagicMock()
        fake_archive.__enter__.return_value = fake_archive
        fake_archive.__exit__.return_value = False
        fake_archive.infolist.return_value = [SimpleNamespace(file_size=1, flag_bits=1)]
        with patch(
            "apps.scheduling.services.roster_imports.parsing.zipfile.ZipFile",
            return_value=fake_archive,
        ):
            with self.assertRaisesMessage(roster_imports.RosterImportError, "Encrypted"):
                roster_imports.parsing._parse_xlsx(b"zip")

        valid_zip = io.BytesIO()
        with zipfile.ZipFile(valid_zip, "w") as archive:
            archive.writestr("placeholder", "x")
        with patch("openpyxl.load_workbook", side_effect=ValueError("bad workbook")):
            with self.assertRaisesMessage(roster_imports.RosterImportError, "readable"):
                roster_imports.parsing._parse_xlsx(valid_zip.getvalue())

        blank = Workbook()
        blank_output = io.BytesIO()
        blank.save(blank_output)
        with self.assertRaisesMessage(roster_imports.RosterImportError, "no non-empty"):
            roster_imports.parsing._parse_xlsx(blank_output.getvalue())

        workbook = Workbook()
        workbook.active.append(["name", "email"])
        workbook.active.append(["Ada", "ada@example.com"])
        output = io.BytesIO()
        workbook.save(output)
        with (
            patch.object(roster_imports.parsing, "MAX_COLUMNS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "more than 1 columns"),
        ):
            roster_imports.parsing._parse_xlsx(output.getvalue())
        with (
            patch.object(roster_imports.parsing, "MAX_PREVIEW_ROWS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "at most 1"),
        ):
            roster_imports.parsing._parse_xlsx(output.getvalue())

        declared_large = Workbook()
        declared_large.active.append(["name", "email"])
        declared_large.active.append(["One", "one@example.com"])
        declared_large.active.append(["Two", "two@example.com"])
        declared_large_output = io.BytesIO()
        declared_large.save(declared_large_output)
        with (
            patch.object(roster_imports.parsing, "MAX_PREVIEW_ROWS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "declares more than 2"),
        ):
            roster_imports.parsing._parse_xlsx(declared_large_output.getvalue())

        fake_worksheet = MagicMock(max_column=1, max_row=1, title="Mock")
        fake_worksheet.iter_rows.return_value = [[_Cell("name"), _Cell("email")]]
        fake_workbook = MagicMock(worksheets=[fake_worksheet])
        with (
            patch.object(roster_imports.parsing, "MAX_COLUMNS", 1),
            patch("openpyxl.load_workbook", return_value=fake_workbook),
            self.assertRaisesMessage(roster_imports.RosterImportError, "row 1 has more than 1"),
        ):
            roster_imports.parsing._parse_xlsx(valid_zip.getvalue())
        fake_workbook.close.assert_called_once()

        blank_then_value = Workbook()
        blank_then_value.active["A2"] = "name"
        blank_then_value_output = io.BytesIO()
        blank_then_value.save(blank_then_value_output)
        self.assertEqual(
            roster_imports.parsing._parse_xlsx(blank_then_value_output.getvalue())[0]["row_number"],
            2,
        )
