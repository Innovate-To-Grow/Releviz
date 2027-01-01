import json

from django.http import QueryDict

from apps.core.tests.admin_exports.fixtures import (
    XLSX_CONTENT_TYPE,
    DataExportMixinCase,
    _confirmed_post,
    _load_xlsx,
    _make_log,
    _make_post_request,
)
from apps.core.tests.support.members import make_admin
from apps.mail.models import EmailMessageLog


class ExportFilesTests(DataExportMixinCase):
    def test_initial_post_renders_column_selection_template(self):
        log = _make_log()
        request = _make_post_request(
            self.factory,
            {"action": "export_data", "_selected_action": [str(log.pk)]},
        )
        request.user = make_admin(email="export-admin@example.com")

        response = self.admin.export_data(
            request,
            EmailMessageLog.objects.filter(pk=log.pk),
        )

        self.assertEqual(response.template_name, "core/actions/export_columns.html")
        self.assertIn(str(log.pk), response.context_data["pks"])
        self.assertGreater(len(response.context_data["available_fields"]), 0)
        self.assertEqual(response.context_data["default_filename"], "emailmessagelog")
        self.assertEqual(len(response.context_data["formats"]), 2)

    def test_xlsx_confirmed_post_returns_styled_workbook(self):
        first = _make_log(subject="Alpha", recipient="alpha@example.com")
        second = _make_log(subject="Beta", recipient="beta@example.com")
        queryset = EmailMessageLog.objects.filter(pk__in=[first.pk, second.pk]).order_by("subject")

        response = self.admin.export_data(_confirmed_post(self.factory), queryset)

        self.assertEqual(response["Content-Type"], XLSX_CONTENT_TYPE)
        self.assertIn("attachment", response["Content-Disposition"])
        self.assertIn("emailmessagelog_", response["Content-Disposition"])
        workbook = _load_xlsx(response.content)
        rows = list(workbook.active.iter_rows(values_only=True))
        header = rows[0]
        self.assertIn("Subject", header)
        self.assertIn("Recipient", header)
        self.assertEqual({row[header.index("Subject")] for row in rows[1:]}, {"Alpha", "Beta"})
        self.assertEqual(workbook.active.cell(row=1, column=1).fill.start_color.rgb, "004472C4")

    def test_selected_columns_limit_exported_fields(self):
        log = _make_log(subject="Selected", message_type="reminder")
        request = _make_post_request(self.factory, QueryDict(mutable=True))
        request.POST = QueryDict(mutable=True)
        request.POST.update(
            {"action": "export_data", "export_confirm": "1", "export_format": "xlsx"}
        )
        request.POST.setlist("export_fields", ["subject", "message_type"])

        response = self.admin.export_data(
            request,
            EmailMessageLog.objects.filter(pk=log.pk),
        )
        rows = list(_load_xlsx(response.content).active.iter_rows(values_only=True))
        self.assertEqual(rows, [("Subject", "Message Type"), ("Selected", "reminder")])

    def test_empty_selection_exports_all_columns(self):
        _make_log()
        response = self.admin.export_data(
            _confirmed_post(self.factory),
            EmailMessageLog.objects.all(),
        )
        header = next(_load_xlsx(response.content).active.iter_rows(values_only=True))
        self.assertEqual(len(header), len(EmailMessageLog._meta.fields))

    def test_user_filename_and_blank_fallback(self):
        _make_log()
        custom = self.admin.export_data(
            _confirmed_post(self.factory, {"export_filename": "my_custom_report"}),
            EmailMessageLog.objects.all(),
        )
        fallback = self.admin.export_data(
            _confirmed_post(self.factory, {"export_filename": "   "}),
            EmailMessageLog.objects.all(),
        )
        self.assertIn("my_custom_report_", custom["Content-Disposition"])
        self.assertIn("emailmessagelog_", fallback["Content-Disposition"])

    def test_json_format_returns_data_and_custom_filename(self):
        first = _make_log(subject="First", recipient="first@example.com")
        second = _make_log(subject="Second", recipient="second@example.com")
        response = self.admin.export_data(
            _confirmed_post(
                self.factory,
                {"export_format": "json", "export_filename": "message_report"},
            ),
            EmailMessageLog.objects.filter(pk__in=[first.pk, second.pk]),
        )

        self.assertEqual(response["Content-Type"], "application/json")
        self.assertIn("message_report_", response["Content-Disposition"])
        data = json.loads(response.content)
        self.assertEqual({item["subject"] for item in data}, {"First", "Second"})
        self.assertEqual(set(data[0]), {field.name for field in EmailMessageLog._meta.fields})

    def test_json_format_respects_column_selection(self):
        _make_log(subject="Filtered")
        request = _make_post_request(self.factory, QueryDict(mutable=True))
        request.POST = QueryDict(mutable=True)
        request.POST.update(
            {"action": "export_data", "export_confirm": "1", "export_format": "json"}
        )
        request.POST.setlist("export_fields", ["subject", "status"])
        response = self.admin.export_data(request, EmailMessageLog.objects.all())
        self.assertEqual(set(json.loads(response.content)[0]), {"subject", "status"})
