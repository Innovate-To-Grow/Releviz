from unittest.mock import patch

from django.test import RequestFactory, TestCase, override_settings

from apps.core.models import AWSCredentialConfig
from apps.core.tests.admin_confirmation_views.fixtures import _host_admin, _wire_request


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class DeleteViewBranchesTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.admin = _host_admin()
        self.host = AWSCredentialConfig.objects.create(name="Delete", is_active=False)

    def test_skip_confirmation_defers_to_super(self):
        request = _wire_request(self.factory.post("/admin/", {"_autosave": "1", "post": "yes"}))
        sentinel = object()
        with patch(
            "django.contrib.admin.options.ModelAdmin.delete_view",
            return_value=sentinel,
        ) as super_del:
            result = self.admin.delete_view(request, str(self.host.pk))
        self.assertIs(result, sentinel)
        super_del.assert_called_once()

    def test_confirmed_delete_key_routes_to_executor(self):
        request = _wire_request(
            self.factory.post("/admin/", {"_confirmed_delete": "1", "post": "yes"})
        )
        sentinel = object()
        with patch.object(
            self.admin, "_execute_confirmed_delete", return_value=sentinel
        ) as exec_del:
            result = self.admin.delete_view(request, str(self.host.pk))
        self.assertIs(result, sentinel)
        exec_del.assert_called_once()

    def test_missing_object_defers_to_super(self):
        request = _wire_request(self.factory.post("/admin/", {"post": "yes"}))
        sentinel = object()
        with (
            patch.object(self.admin, "get_object", return_value=None),
            patch(
                "django.contrib.admin.options.ModelAdmin.delete_view",
                return_value=sentinel,
            ) as super_del,
        ):
            result = self.admin.delete_view(request, "deadbeef")
        self.assertIs(result, sentinel)
        super_del.assert_called_once()
