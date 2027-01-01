from __future__ import annotations

from unittest.mock import patch

from django.test import RequestFactory, TestCase


class ImportResultMessageTests(TestCase):
    def test_import_view_appends_error_count_to_message(self):
        """Success message includes error count when errors present."""
        from apps.authn.admin import member_actions as helpers
        from apps.authn.services.member_import.types import ImportResult

        captured = {}

        class FakeAdmin:
            def has_view_permission(self, request, obj=None):
                return True

            def message_user(self, request, message, level=None):
                captured["message"] = message
                captured["level"] = level

        result = ImportResult(
            success=True,
            created_count=1,
            updated_count=0,
            skipped_count=0,
            errors=["row 5 bad email"],
        )

        request = RequestFactory().post("/import/", {})

        with (
            patch.object(helpers, "MemberImportForm") as FormCls,
            patch(
                "apps.authn.services.member_import.import_members_from_excel",
                return_value=result,
            ),
            patch.object(helpers, "build_import_context", return_value={}),
            patch.object(helpers, "render", return_value="rendered"),
        ):
            form = FormCls.return_value
            form.is_valid.return_value = True
            form.cleaned_data = {
                "excel_file": object(),
                "set_password": "",
                "update_existing": False,
            }
            helpers.import_excel_view(FakeAdmin(), request)

        self.assertIn("1 error(s)", captured["message"])
        self.assertEqual(captured["level"], "warning")
