from io import BytesIO

from django.test import TestCase

try:
    from openpyxl import Workbook
except ImportError:  # pragma: no cover - test environment should include openpyxl
    Workbook = None


class ImportMembersExcelCase(TestCase):
    HEADERS = ["Primary Email", "First Name", "Last Name"]

    def _build_workbook(self, rows: list[list[str]], headers: list[str] | None = None):
        if Workbook is None:
            self.fail("openpyxl is required for import tests")

        workbook = Workbook()
        worksheet = workbook.active
        worksheet.append(headers if headers is not None else self.HEADERS)
        for row in rows:
            worksheet.append(row)

        payload = BytesIO()
        workbook.save(payload)
        payload.seek(0)
        return payload

    def _build_full_workbook(self, rows: list[list]):
        headers = [
            "Primary Email",
            "First Name",
            "Last Name",
            "Secondary Email",
        ]
        return self._build_workbook(rows, headers=headers)
