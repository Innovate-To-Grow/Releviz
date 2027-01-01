from unittest.mock import patch

from django.contrib.admin.exceptions import DisallowedModelAdminToField
from django.contrib.admin.options import TO_FIELD_VAR
from django.core.exceptions import PermissionDenied
from django.test import RequestFactory, TestCase, override_settings

from apps.core.models import AWSCredentialConfig
from apps.core.tests.admin_confirmation_views.fixtures import _host_admin, _wire_request


class ShouldSkipConfirmationTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.admin = _host_admin()

    def test_skip_when_require_confirmation_false(self):
        request = _wire_request(self.factory.post("/admin/"))
        with patch.object(type(self.admin), "require_confirmation", False):
            self.assertTrue(self.admin._should_skip_confirmation(request))

    @override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
    def test_skip_on_autosave(self):
        request = _wire_request(self.factory.post("/admin/", {"_autosave": "1"}))
        self.assertTrue(self.admin._should_skip_confirmation(request))

    @override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
    def test_no_skip_for_plain_post(self):
        request = _wire_request(self.factory.post("/admin/", {"x": "1"}))
        self.assertFalse(self.admin._should_skip_confirmation(request))


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ChangeformObjectMissingTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.admin = _host_admin()

    def test_confirmed_save_key_routes_to_executor(self):
        request = _wire_request(
            self.factory.post("/admin/", {"_confirmed_save": "1", "name": "Config Z"})
        )
        pending = {"token": "keep-this-token", "file_keys": {}}
        request.session[self.admin._session_key()] = pending
        sentinel = object()
        with patch.object(
            self.admin, "_execute_confirmed_save", return_value=sentinel
        ) as exec_save:
            result = self.admin.changeform_view(request, object_id=None)
        self.assertIs(result, sentinel)
        exec_save.assert_called_once()
        self.assertEqual(request.session[self.admin._session_key()], pending)

    def test_save_as_new_checks_add_permission_before_constructing_formsets(self):
        request = _wire_request(
            self.factory.post(
                "/admin/",
                {"_saveasnew": "1", "name": "Copy", "is_active": "on"},
            )
        )

        with (
            patch.object(self.admin, "has_add_permission", return_value=False) as has_add,
            patch.object(self.admin, "get_object") as get_object,
            patch.object(self.admin, "_create_formsets") as create_formsets,
            patch.object(self.admin, "get_confirmation_diff") as diff_hook,
        ):
            with self.assertRaises(PermissionDenied):
                self.admin.changeform_view(request, object_id="existing-object")

        has_add.assert_called_once_with(request)
        get_object.assert_not_called()
        create_formsets.assert_not_called()
        diff_hook.assert_not_called()

    def test_change_checks_permission_before_constructing_formsets(self):
        host = AWSCredentialConfig.objects.create(name="Read only", is_active=True)
        request = _wire_request(
            self.factory.post(
                "/admin/",
                {"name": "Changed", "is_active": "on"},
            )
        )

        with (
            patch.object(self.admin, "has_change_permission", return_value=False) as has_change,
            patch.object(self.admin, "_create_formsets") as create_formsets,
            patch.object(self.admin, "get_confirmation_diff") as diff_hook,
        ):
            with self.assertRaises(PermissionDenied):
                self.admin.changeform_view(request, object_id=str(host.pk))

        has_change.assert_called_once_with(request, host)
        create_formsets.assert_not_called()
        diff_hook.assert_not_called()

    def test_disallowed_to_field_is_rejected_before_object_or_formset_lookup(self):
        request = _wire_request(
            self.factory.post(
                "/admin/",
                {
                    TO_FIELD_VAR: "name",
                    "name": "Changed",
                    "is_active": "on",
                },
            )
        )

        with (
            patch.object(self.admin, "to_field_allowed", return_value=False) as allowed,
            patch.object(self.admin, "get_object") as get_object,
            patch.object(self.admin, "_create_formsets") as create_formsets,
            patch.object(self.admin, "get_confirmation_diff") as diff_hook,
        ):
            with self.assertRaises(DisallowedModelAdminToField):
                self.admin.changeform_view(request, object_id="existing-object")

        allowed.assert_called_once_with(request, "name")
        get_object.assert_not_called()
        create_formsets.assert_not_called()
        diff_hook.assert_not_called()

    def test_missing_object_defers_to_super(self):
        request = _wire_request(self.factory.post("/admin/", {"name": "Missing"}))
        sentinel = object()
        with (
            patch.object(self.admin, "get_object", return_value=None),
            patch(
                "django.contrib.admin.options.ModelAdmin.changeform_view",
                return_value=sentinel,
            ) as super_view,
        ):
            result = self.admin.changeform_view(request, object_id="deadbeef")
        self.assertIs(result, sentinel)
        super_view.assert_called_once()
