from unittest.mock import patch

from django.contrib import admin
from django.test import RequestFactory, TestCase, override_settings

from apps.core.admin.service_credentials import AWSCredentialConfigAdmin
from apps.core.models import AWSCredentialConfig
from apps.core.tests.support.members import make_superuser


class AWSCredentialConfigAdminBehaviorTests(TestCase):
    def setUp(self):
        self.model_admin = AWSCredentialConfigAdmin(AWSCredentialConfig, admin.site)

    @override_settings(FIELD_ENCRYPTION_KEY="unit-test-encryption-key")
    def test_badges_and_access_key_mask_cover_both_states(self):
        configured = AWSCredentialConfig(
            name="Configured", is_active=True, access_key_id="AKIA12345678"
        )
        configured.set_secret_access_key("secret")
        empty = AWSCredentialConfig(name="Empty")

        self.assertEqual(self.model_admin.status_badge(configured), ("Active", "success"))
        self.assertEqual(self.model_admin.status_badge(empty), ("Inactive", "danger"))
        self.assertEqual(self.model_admin.configured_badge(configured), ("Yes", "success"))
        self.assertEqual(self.model_admin.configured_badge(empty), ("No", "warning"))
        self.assertEqual(self.model_admin.access_key_masked(configured), "...5678")
        self.assertEqual(self.model_admin.access_key_masked(empty), "—")

    @patch("apps.core.admin.service_credentials.messages.success")
    @patch("apps.core.admin.service_credentials.cache.delete")
    def test_activate_action_activates_config_and_clears_usage_caches(self, cache_delete, success):
        credentials = AWSCredentialConfig.objects.create(name="Inactive")
        request = RequestFactory().post("/")

        response = self.model_admin.activate_this_config(request, credentials.pk)

        credentials.refresh_from_db()
        self.assertTrue(credentials.is_active)
        self.assertEqual(response.status_code, 302)
        self.assertEqual(cache_delete.call_count, 2)
        success.assert_called_once()

    @patch("apps.core.admin.service_credentials._clear_usage_dashboard_cache")
    @patch("apps.core.admin_tools.common.base.BaseModelAdmin.save_model")
    def test_save_model_delegates_and_clears_usage_cache(self, save_model, clear_cache):
        request = RequestFactory().post("/")
        credentials = AWSCredentialConfig(name="Changed")

        self.model_admin.save_model(request, credentials, form=None, change=False)

        save_model.assert_called_once_with(request, credentials, None, False)
        clear_cache.assert_called_once_with()

    def test_active_config_cannot_be_deleted_but_inactive_config_can(self):
        request = RequestFactory().get("/")
        request.user = make_superuser()

        self.assertFalse(
            self.model_admin.has_delete_permission(
                request, AWSCredentialConfig(name="Active", is_active=True)
            )
        )
        self.assertTrue(
            self.model_admin.has_delete_permission(
                request, AWSCredentialConfig(name="Inactive", is_active=False)
            )
        )

    @patch("apps.core.admin_tools.common.base.BaseModelAdmin.get_actions")
    def test_get_actions_forwards_location_and_removes_delete(self, get_actions):
        get_actions.return_value = {
            "delete_selected": (object(), "delete_selected", "Delete selected"),
            "keep": (object(), "keep", "Keep"),
        }
        request = RequestFactory().get("/")
        action_location = object()

        actions = self.model_admin.get_actions(
            request,
            action_location=action_location,
        )

        self.assertNotIn("delete_selected", actions)
        self.assertIn("keep", actions)
        get_actions.assert_called_once_with(
            request,
            action_location=action_location,
        )

    @patch("apps.core.admin_tools.common.base.BaseModelAdmin.get_actions")
    def test_get_actions_without_location_removes_delete(self, get_actions):
        get_actions.return_value = {
            "delete_selected": (object(), "delete_selected", "Delete selected"),
            "keep": (object(), "keep", "Keep"),
        }
        request = RequestFactory().get("/")

        actions = self.model_admin.get_actions(request)

        self.assertNotIn("delete_selected", actions)
        self.assertIn("keep", actions)
        get_actions.assert_called_once_with(request)
