import json
from datetime import date
from unittest.mock import patch

from django.test import RequestFactory, TestCase
from django.utils import timezone

from apps.core.admin_tools.mixins import DataExportMixin, ExcelExportMixin
from apps.core.tests.admin_exports.fixtures import (
    DataExportMixinCase,
    _DataExportAdmin,
    _make_event,
    _make_log,
    _TimestampAdmin,
)
from apps.mail.models import EmailMessageLog
from apps.scheduling.models import Event


class TimestampedAdminMixinTest(TestCase):
    def setUp(self):
        self.admin = _TimestampAdmin()
        self.request = RequestFactory().get("/admin/")

    def test_readonly_includes_timestamp_fields(self):
        readonly = self.admin.get_readonly_fields(self.request)
        self.assertIn("created_at", readonly)
        self.assertIn("updated_at", readonly)

    def test_list_display_includes_created_at(self):
        self.assertIn("created_at", self.admin.get_list_display(self.request))


class ExportFieldsTests(DataExportMixinCase):
    def test_actions_include_export_data_as_unbound_method(self):
        actions = self.admin.get_actions(self.request)
        self.assertIn("export_data", actions)
        action = actions["export_data"]
        func = action.func if hasattr(action, "func") else action[0]
        self.assertFalse(hasattr(func, "__self__"))

    def test_actions_forward_location_and_omit_unavailable_export(self):
        action_location = object()
        actions = self.admin.get_actions(
            self.request,
            action_location=action_location,
        )
        self.assertIn("export_data", actions)

        with patch.object(self.admin, "get_action", return_value=None):
            actions = self.admin.get_actions(
                self.request,
                action_location=action_location,
            )
        self.assertNotIn("export_data", actions)

    def test_excel_export_mixin_alias(self):
        self.assertIs(ExcelExportMixin, DataExportMixin)

    def test_default_fields_use_current_model_fields_and_labels(self):
        fields = dict(self.admin.get_export_fields())
        self.assertEqual(list(fields), [field.name for field in EmailMessageLog._meta.fields])
        self.assertEqual(fields["message_type"], "Message Type")
        self.assertEqual(fields["provider_message_id"], "Provider Message Id")

    def test_backward_compat_get_excel_export_fields(self):
        self.assertEqual(self.admin.get_excel_export_fields(), self.admin.get_export_fields())

    def test_value_none_returns_empty_string(self):
        self.assertEqual(self.admin.get_export_value(_make_log(), "event"), "")

    def test_value_datetime_formatted(self):
        log = _make_log()
        dt = timezone.now()
        EmailMessageLog.objects.filter(pk=log.pk).update(created_at=dt)
        log.refresh_from_db()
        self.assertEqual(
            self.admin.get_export_value(log, "created_at"),
            dt.strftime("%Y-%m-%d %H:%M:%S"),
        )

    def test_value_uuid_returned_as_string(self):
        event = _make_event()
        admin = _DataExportAdmin()
        admin.model = Event
        self.assertEqual(admin.get_export_value(event, "event_id"), str(event.event_id))

    def test_value_string_returned_as_is(self):
        log = _make_log(subject="Hello")
        self.assertEqual(self.admin.get_export_value(log, "subject"), "Hello")

    def test_value_date_formatted(self):
        class FakeDateObject:
            date_field = date(2025, 3, 15)

        self.assertEqual(
            self.admin.get_export_value(FakeDateObject(), "date_field"),
            "2025-03-15",
        )

    def test_value_list_and_dict_serialized_as_json(self):
        log = _make_log()
        log.test_list = [{"q": "Color?", "a": "Blue"}]
        log.test_dict = {"key": "value", "num": 42}
        self.assertEqual(
            self.admin.get_export_value(log, "test_list"),
            '[{"q": "Color?", "a": "Blue"}]',
        )
        self.assertEqual(
            json.loads(self.admin.get_export_value(log, "test_dict")),
            {"key": "value", "num": 42},
        )

    def test_value_bool_returns_yes_no(self):
        class FakeBoolObject:
            active = True
            deleted = False

        self.assertEqual(self.admin.get_export_value(FakeBoolObject(), "active"), "Yes")
        self.assertEqual(self.admin.get_export_value(FakeBoolObject(), "deleted"), "No")

    def test_related_object_value_returned_as_str(self):
        event = _make_event("EXPORT2")
        log = _make_log(event=event)
        self.assertEqual(self.admin.get_export_value(log, "event"), str(event))

    def test_backward_compat_get_excel_export_value(self):
        log = _make_log(subject="Compatibility")
        self.assertEqual(
            self.admin.get_excel_export_value(log, "subject"),
            self.admin.get_export_value(log, "subject"),
        )
