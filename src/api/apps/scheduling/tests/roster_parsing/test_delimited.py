import csv
from unittest.mock import patch

from django.test import SimpleTestCase

from apps.scheduling.services import roster_imports


class DelimitedTests(SimpleTestCase):
    def test_delimited_parser_rejects_malformed_and_bounded_input(self):
        with (
            patch.object(roster_imports.parsing, "MAX_UNCOMPRESSED_BYTES", 2),
            self.assertRaisesMessage(roster_imports.RosterImportError, "25 MiB"),
        ):
            roster_imports.parsing._parse_delimited(b"abc", worksheet="CSV")
        with self.assertRaisesMessage(roster_imports.RosterImportError, "UTF-8"):
            roster_imports.parsing._parse_delimited(b"\xff", worksheet="CSV")
        with self.assertRaisesMessage(roster_imports.RosterImportError, "null bytes"):
            roster_imports.parsing._parse_delimited(b"name\x00,email", worksheet="CSV")
        with self.assertRaisesMessage(roster_imports.RosterImportError, "empty"):
            roster_imports.parsing._parse_delimited(b"\n,\n", worksheet="CSV")

        with patch(
            "apps.scheduling.services.roster_imports.parsing.csv.Sniffer.sniff",
            side_effect=csv.Error,
        ):
            parsed = roster_imports.parsing._parse_delimited(
                b"name\temail\nAda\tada@example.com", worksheet="P"
            )
        self.assertEqual(parsed[1]["raw_values"], ["Ada", "ada@example.com"])

        with (
            patch.object(roster_imports.parsing, "MAX_COLUMNS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "more than 1 columns"),
        ):
            roster_imports.parsing._parse_delimited(b"a,b", worksheet="CSV")
        with (
            patch.object(roster_imports.parsing, "MAX_PREVIEW_ROWS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "at most 1"),
        ):
            roster_imports.parsing._parse_delimited(b"a\nb", worksheet="CSV")

        def broken_reader(*_args, **_kwargs):
            yield ["name"]
            raise csv.Error("broken quoting")

        with (
            patch("apps.scheduling.services.roster_imports.parsing.csv.reader", broken_reader),
            self.assertRaisesMessage(roster_imports.RosterImportError, "could not be parsed"),
        ):
            roster_imports.parsing._parse_delimited(b"name", worksheet="CSV")
