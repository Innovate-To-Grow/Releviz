from unittest.mock import patch

from django.test import RequestFactory, TestCase, override_settings

from apps.core.tests.admin_confirmation_views.fixtures import _host_admin, _wire_request


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ExecuteConfirmedTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.admin = _host_admin()

    def test_execute_confirmed_save_strips_marker(self):
        request = _wire_request(
            self.factory.post("/admin/", {"_confirmed_save": "1", "name": "Config Y"})
        )
        captured = {}

        def capture(req, object_id, form_url, extra):
            captured["post"] = req.POST
            return "OK"

        with patch("django.contrib.admin.options.ModelAdmin.changeform_view", side_effect=capture):
            self.admin._execute_confirmed_save(request, None, "", None)
        self.assertNotIn("_confirmed_save", captured["post"])
        self.assertIn("name", captured["post"])

    def test_execute_confirmed_delete_strips_marker(self):
        request = _wire_request(
            self.factory.post("/admin/", {"_confirmed_delete": "1", "post": "yes"})
        )
        captured = {}

        def capture(req, object_id, extra):
            captured["post"] = req.POST
            return "OK"

        with patch("django.contrib.admin.options.ModelAdmin.delete_view", side_effect=capture):
            self.admin._execute_confirmed_delete(request, "id", None)
        self.assertNotIn("_confirmed_delete", captured["post"])
