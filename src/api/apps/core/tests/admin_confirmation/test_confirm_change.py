from django.test import TestCase, override_settings
from django.urls import reverse

from apps.core.models import AWSCredentialConfig
from apps.core.tests.admin_confirmation.changes import (
    ADD_URL,
    CONFIRM_URL,
    _confirm_change_data,
    _form_data,
)
from apps.core.tests.support.members import make_superuser


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ConfirmOnSaveChangeAndDeleteTests(TestCase):
    def setUp(self):
        make_superuser()
        self.client.login(username="admin@example.com", password="testpass123")
        self.config = AWSCredentialConfig.objects.create(name="Original", is_active=False)

    def _change_url(self):
        return reverse("admin:core_awscredentialconfig_change", args=[self.config.pk])

    def _delete_url(self):
        return reverse("admin:core_awscredentialconfig_delete", args=[self.config.pk])

    def test_change_confirmation_shows_diff_and_updates(self):
        response = self.client.post(self._change_url(), _form_data("Changed"))
        self.assertEqual(response.status_code, 302)
        self.assertIn("confirm-change", response.url)

        response = self.client.get(reverse(CONFIRM_URL))
        self.assertContains(response, "Changing")
        self.assertContains(response, "Original")
        self.assertContains(response, "Changed")

        self.client.post(
            reverse(CONFIRM_URL),
            _confirm_change_data(self.client, "AWS credential"),
        )
        self.config.refresh_from_db()
        self.assertEqual(self.config.name, "Changed")

    def test_no_change_skips_confirmation(self):
        response = self.client.post(self._change_url(), _form_data("Original"))
        self.assertNotIn("confirm-change", response.url if response.status_code == 302 else "")

    def test_delete_confirmation_shows_details_and_removes_object(self):
        response = self.client.post(self._delete_url(), {"post": "yes"})
        self.assertEqual(response.status_code, 302)
        self.assertIn("confirm-change", response.url)

        response = self.client.get(reverse(CONFIRM_URL))
        self.assertContains(response, "Deleting")
        self.assertContains(response, "Original")

        self.client.post(
            reverse(CONFIRM_URL),
            _confirm_change_data(self.client, "AWS credential"),
        )
        self.assertFalse(AWSCredentialConfig.objects.filter(pk=self.config.pk).exists())

    def test_wrong_word_does_not_delete(self):
        self.client.post(self._delete_url(), {"post": "yes"})
        self.client.post(
            reverse(CONFIRM_URL),
            _confirm_change_data(self.client, "NOPE"),
            follow=True,
        )
        self.assertTrue(AWSCredentialConfig.objects.filter(pk=self.config.pk).exists())


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ConfirmOnSaveSkipAndValidationTests(TestCase):
    def setUp(self):
        make_superuser()
        self.client.login(username="admin@example.com", password="testpass123")

    def test_popup_mode_skips_confirmation(self):
        data = _form_data("Popup") | {"_popup": "1"}
        response = self.client.post(reverse(ADD_URL), data)
        self.assertNotIn("confirm-change", response.url if response.status_code == 302 else "")
        self.assertTrue(AWSCredentialConfig.objects.filter(name="Popup").exists())

    def test_no_pending_change_shows_error(self):
        response = self.client.get(reverse(CONFIRM_URL), follow=True)
        self.assertContains(response, "No pending change found")

    @override_settings(ADMIN_REQUIRE_CONFIRMATION=False)
    def test_disabled_setting_saves_directly(self):
        self.client.post(reverse(ADD_URL), _form_data("Direct"))
        self.assertTrue(AWSCredentialConfig.objects.filter(name="Direct").exists())

    def test_invalid_form_shows_errors_not_confirmation(self):
        response = self.client.post(reverse(ADD_URL), _form_data(""))
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("confirm-change", response.get("Location", ""))
