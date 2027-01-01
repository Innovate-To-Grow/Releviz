import json
from datetime import date

from django.test import RequestFactory, TestCase

from apps.core.tests.admin_exports.fixtures import (
    _confirmed_post,
    _DataExportAdmin,
    _DataExportCustomAdmin,
    _load_xlsx,
    _make_event,
    _make_log,
)
from apps.mail.models import EmailMessageLog
from apps.scheduling.models import Event


class DataExportMixinCustomFieldsTest(TestCase):
    def setUp(self):
        self.admin = _DataExportCustomAdmin()
        self.factory = RequestFactory()

    def test_custom_fields_and_labels(self):
        self.assertEqual(
            self.admin.get_export_fields(),
            [
                ("subject", "Subject"),
                ("message_type", "Message Type"),
                ("created_at", "Created At"),
            ],
        )

    def test_custom_fields_and_filename_apply_to_xlsx(self):
        _make_log(subject="Custom", message_type="welcome")
        response = self.admin.export_data(
            _confirmed_post(self.factory),
            EmailMessageLog.objects.all(),
        )
        rows = list(_load_xlsx(response.content).active.iter_rows(values_only=True))
        self.assertIn("custom_email_logs_", response["Content-Disposition"])
        self.assertEqual(rows[0], ("Subject", "Message Type", "Created At"))
        self.assertEqual(rows[1][0:2], ("Custom", "welcome"))

    def test_custom_filename_applies_to_json(self):
        _make_log()
        response = self.admin.export_data(
            _confirmed_post(self.factory, {"export_format": "json"}),
            EmailMessageLog.objects.all(),
        )
        self.assertIn("custom_email_logs_", response["Content-Disposition"])

    def test_backward_compat_properties_and_setters(self):
        self.assertEqual(
            self.admin.excel_export_fields,
            ["subject", "message_type", "created_at"],
        )
        self.assertEqual(self.admin.excel_export_filename, "custom_email_logs")
        self.admin.excel_export_fields = ["subject"]
        self.admin.excel_export_filename = "renamed"
        self.assertEqual(self.admin.export_fields, ["subject"])
        self.assertEqual(self.admin.export_filename, "renamed")

    def test_get_export_fields_falls_back_for_unknown_field(self):
        self.admin.export_fields = ["subject", "not_a_real_field"]
        fields = dict(self.admin.get_export_fields())
        self.assertEqual(fields["subject"], "Subject")
        self.assertEqual(fields["not_a_real_field"], "Not A Real Field")


class DataExportCurrentSchedulingValueTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()

    def test_json_export_with_date_value_does_not_crash(self):
        class FakeDateObject:
            date_field = date(2025, 6, 15)

        admin = _DataExportAdmin()
        admin.export_fields = ["date_field"]
        response = admin.export_data(
            _confirmed_post(self.factory, {"export_format": "json"}),
            [FakeDateObject()],
        )
        self.assertEqual(json.loads(response.content), [{"date_field": "2025-06-15"}])

    def test_json_export_with_current_json_field_does_not_crash(self):
        event = _make_event("EXPORT3")
        admin = _DataExportAdmin()
        admin.model = Event
        admin.export_fields = ["code", "days"]
        response = admin.export_data(
            _confirmed_post(self.factory, {"export_format": "json"}),
            Event.objects.filter(pk=event.pk),
        )
        self.assertEqual(json.loads(response.content), [{"code": "EXPORT3", "days": "[1, 3, 5]"}])
