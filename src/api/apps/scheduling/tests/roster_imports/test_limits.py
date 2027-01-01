import io
import zipfile

from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import Workbook

from apps.scheduling.models import RosterImportBatch
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class LimitsTests(RosterImportApiCase):
    def test_xlsx_requires_sheet_selection_and_rejects_formula_cells(self):
        workbook = Workbook()
        first = workbook.active
        first.title = "Faculty"
        first.append(["name", "email"])
        first.append(["Ada", "ada@example.com"])
        second = workbook.create_sheet("Students")
        second.append(["name", "email"])
        second.append(["Grace", '=LOWER("GRACE@EXAMPLE.COM")'])
        output = io.BytesIO()
        workbook.save(output)

        response = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {"file": SimpleUploadedFile("roster.xlsx", output.getvalue())},
            format="multipart",
        )
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.data["import"]["selectedWorksheet"])
        self.assertEqual(len(response.data["import"]["worksheets"]), 2)
        import_id = response.data["import"]["id"]

        selected = self.client.put(
            f"/events/roster-imports/{import_id}?code={self.event.code}",
            {
                "worksheet": "Students",
                "columnMapping": {"name": 0, "email": 1},
            },
            format="json",
        )
        self.assertEqual(selected.status_code, 200)
        self.assertEqual(selected.data["import"]["summary"]["invalid"], 1)
        rows = self.client.get(f"/events/roster-imports/{import_id}/rows?code={self.event.code}")
        self.assertIn("formula", " ".join(rows.data["rows"][0]["errors"]).lower())

    def test_upload_size_uncompressed_size_and_column_limits(self):
        oversized = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {
                "file": SimpleUploadedFile(
                    "large.csv",
                    b"x" * (5 * 1024 * 1024 + 1),
                )
            },
            format="multipart",
        )
        self.assertEqual(oversized.status_code, 400)
        self.assertIn("5 MiB", oversized.data["error"])

        bomb = io.BytesIO()
        with zipfile.ZipFile(bomb, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("large.bin", b"0" * (25 * 1024 * 1024 + 1))
        uncompressed = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {"file": SimpleUploadedFile("large.xlsx", bomb.getvalue())},
            format="multipart",
        )
        self.assertEqual(uncompressed.status_code, 400)
        self.assertIn("25 MiB", uncompressed.data["error"])

        too_wide = self.paste(
            ",".join(f"c{index}" for index in range(51))
            + "\n"
            + ",".join("value" for _ in range(51))
        )
        self.assertEqual(too_wide.status_code, 400)
        self.assertIn("50 columns", too_wide.data["error"])

    def test_import_rejects_more_than_one_thousand_valid_rows(self):
        content = "name,email\n" + "\n".join(
            f"Person {index},person{index}@example.com" for index in range(1001)
        )
        response = self.paste(content)
        self.assertEqual(response.status_code, 400)
        self.assertIn("1000", response.data["error"])
        self.assertEqual(RosterImportBatch.objects.count(), 0)
