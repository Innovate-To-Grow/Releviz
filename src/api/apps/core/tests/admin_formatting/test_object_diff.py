from unittest.mock import MagicMock, patch

from django.test import TestCase

import apps.core.admin_tools.confirmation.fields as logger_module
from apps.core.admin_tools.confirmation.fields import (
    compute_add_diff,
    compute_change_diff,
    compute_delete_diff,
)
from apps.core.models import AWSCredentialConfig


class ComputeAddDiffTest(TestCase):
    def test_returns_all_fields_with_values(self):
        form = MagicMock()
        form.fields = {"name": MagicMock(label="Name"), "active": MagicMock(label="Active")}
        form.cleaned_data = {"name": "Test", "active": True}

        diff = compute_add_diff(form)

        self.assertEqual(len(diff), 2)
        self.assertEqual(diff[0]["field"], "name")
        self.assertEqual(diff[0]["new_value"], "Test")
        self.assertEqual(diff[1]["field"], "active")
        self.assertEqual(diff[1]["new_value"], "Yes")

    def test_skips_fields_not_in_cleaned_data(self):
        form = MagicMock()
        form.fields = {"name": MagicMock(label="Name"), "hidden": MagicMock(label="Hidden")}
        form.cleaned_data = {"name": "Test"}

        diff = compute_add_diff(form)

        self.assertEqual(len(diff), 1)
        self.assertEqual(diff[0]["field"], "name")

    def test_uses_field_name_when_label_is_none(self):
        form = MagicMock()
        form.fields = {"slug": MagicMock(label=None)}
        form.cleaned_data = {"slug": "my-slug"}

        diff = compute_add_diff(form)

        self.assertEqual(diff[0]["label"], "slug")


class ComputeChangeDiffTest(TestCase):
    def test_returns_changed_fields_only(self):
        obj = AWSCredentialConfig.objects.create(name="Old", is_active=True)

        form = MagicMock()
        form.changed_data = ["name"]
        form.fields = {"name": MagicMock(label="Name")}
        form.cleaned_data = {"name": "New"}

        diff = compute_change_diff(AWSCredentialConfig, obj.pk, form)

        self.assertEqual(len(diff), 1)
        self.assertEqual(diff[0]["old_value"], "Old")
        self.assertEqual(diff[0]["new_value"], "New")

    def test_empty_changed_data_returns_empty(self):
        form = MagicMock()
        form.changed_data = []

        diff = compute_change_diff(AWSCredentialConfig, "fake-id", form)

        self.assertEqual(diff, [])

    def test_nonexistent_object_returns_empty(self):
        form = MagicMock()
        form.changed_data = ["name"]
        form.fields = {"name": MagicMock(label="Name")}
        form.cleaned_data = {"name": "New"}

        diff = compute_change_diff(AWSCredentialConfig, 999999, form)

        self.assertEqual(diff, [])


class ComputeDeleteDiffTest(TestCase):
    def test_returns_field_values_for_object(self):
        obj = AWSCredentialConfig.objects.create(name="Delete me", is_active=True)

        diff = compute_delete_diff(obj)

        field_names = [d["field"] for d in diff]
        self.assertIn("name", field_names)
        self.assertIn("is_active", field_names)

        name_entry = next(d for d in diff if d["field"] == "name")
        self.assertEqual(name_entry["value"], "Delete me")

    def test_excludes_id_field(self):
        obj = AWSCredentialConfig.objects.create(name="No id", is_active=True)

        diff = compute_delete_diff(obj)

        field_names = [d["field"] for d in diff]
        self.assertNotIn("id", field_names)

    def test_skips_reverse_relations_without_column(self):
        """Reverse relations (no `column` attr) are skipped in the delete diff."""
        from apps.core.tests.support.members import make_member

        member = make_member(email="reverse@example.com")
        diff = compute_delete_diff(member)
        field_names = [d["field"] for d in diff]
        # Concrete columns appear...
        self.assertIn("first_name", field_names)
        # ...but the reverse contact relation (no column) is skipped.
        self.assertNotIn("contact_emails", field_names)

    def test_skips_fields_that_raise(self):
        """A field whose value access raises is skipped (logged at debug)."""

        class _BoomField:
            name = "explodes"
            column = "explodes"
            verbose_name = "Explodes"

        class _OkField:
            name = "ok_field"
            column = "ok_field"
            verbose_name = "Ok Field"

        class _Meta:
            @staticmethod
            def get_fields():
                return [_BoomField(), _OkField()]

        class _FakeObj:
            _meta = _Meta()

            def __getattribute__(self, item):
                if item == "explodes":
                    raise RuntimeError("cannot read")
                return super().__getattribute__(item)

            ok_field = "fine"

        with patch.object(logger_module.logger, "debug") as debug_log:
            diff = compute_delete_diff(_FakeObj())

        field_names = [d["field"] for d in diff]
        self.assertNotIn("explodes", field_names)
        self.assertIn("ok_field", field_names)
        debug_log.assert_called_once()
