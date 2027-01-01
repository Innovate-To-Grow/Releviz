"""Tests for confirm_on_save_utils helper functions."""

import uuid
from datetime import date, datetime
from unittest.mock import MagicMock

from django.http import QueryDict
from django.test import TestCase
from django.utils import timezone

from apps.core.admin_tools.confirmation.fields import (
    deserialize_post_data,
    format_field_value,
    serialize_post_data,
)


class SerializePostDataTest(TestCase):
    def test_roundtrip_simple_data(self):
        qd = QueryDict(mutable=True)
        qd["name"] = "Hello"
        qd["active"] = "on"

        serialized = serialize_post_data(qd)
        restored = deserialize_post_data(serialized)

        self.assertEqual(restored["name"], "Hello")
        self.assertEqual(restored["active"], "on")

    def test_roundtrip_multi_value_keys(self):
        qd = QueryDict(mutable=True)
        qd.setlist("tags", ["python", "django", "admin"])

        serialized = serialize_post_data(qd)
        restored = deserialize_post_data(serialized)

        self.assertEqual(restored.getlist("tags"), ["python", "django", "admin"])

    def test_empty_querydict(self):
        qd = QueryDict(mutable=True)
        serialized = serialize_post_data(qd)
        restored = deserialize_post_data(serialized)

        self.assertEqual(len(restored), 0)


class FormatFieldValueTest(TestCase):
    def test_none_returns_dash(self):
        self.assertEqual(format_field_value(None), "-")

    def test_bool_true(self):
        self.assertEqual(format_field_value(True), "Yes")

    def test_bool_false(self):
        self.assertEqual(format_field_value(False), "No")

    def test_datetime_formatted(self):
        dt = datetime(2025, 6, 15, 10, 30, 0)
        result = format_field_value(dt)
        self.assertIn("2025-06-15", result)
        self.assertIn("10:30:00", result)

    def test_aware_datetime_includes_timezone(self):
        dt = timezone.now()
        result = format_field_value(dt)
        self.assertIn("UTC", result)

    def test_date_formatted(self):
        d = date(2025, 3, 15)
        self.assertEqual(format_field_value(d), "2025-03-15")

    def test_uuid_as_string(self):
        u = uuid.uuid4()
        self.assertEqual(format_field_value(u), str(u))

    def test_model_instance_uses_str(self):
        obj = MagicMock()
        obj.__str__ = MagicMock(return_value="Mock Object Name")
        self.assertEqual(format_field_value(obj), "Mock Object Name")

    def test_list_serialized_as_json(self):
        result = format_field_value([1, 2, 3])
        self.assertEqual(result, "[1, 2, 3]")

    def test_dict_serialized_as_json(self):
        result = format_field_value({"key": "value"})
        self.assertIn('"key"', result)
        self.assertIn('"value"', result)

    def test_long_string_truncated(self):
        long_str = "x" * 300
        result = format_field_value(long_str)
        self.assertEqual(len(result), 203)  # 200 + "..."
        self.assertTrue(result.endswith("..."))

    def test_short_string_not_truncated(self):
        self.assertEqual(format_field_value("short"), "short")

    def test_integer(self):
        self.assertEqual(format_field_value(42), "42")
