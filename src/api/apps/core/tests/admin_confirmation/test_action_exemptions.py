from django.contrib.admin import helpers
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.authn.models import AdminInvitation
from apps.core.models import BackgroundJob
from apps.core.tests.admin_confirmation.actions import (
    INVITATION_ACTION_SESSION_KEY,
    _confirm_data,
    _failed_job,
)
from apps.core.tests.support.members import make_superuser


@override_settings(ADMIN_REQUIRE_CONFIRMATION=False)
class ConfirmActionDisabledTests(TestCase):
    def setUp(self):
        make_superuser()
        self.client.login(username="admin@example.com", password="testpass123")

    def test_action_executes_immediately_when_disabled(self):
        job = _failed_job("disabled")
        response = self.client.post(
            reverse("admin:core_backgroundjob_changelist"),
            {
                "action": "retry_selected_jobs",
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(job.pk)],
            },
        )

        self.assertEqual(response.status_code, 302)
        self.assertNotIn("confirm-action", response.url)
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ConfirmActionExemptionAndDeleteTests(TestCase):
    def setUp(self):
        make_superuser()
        self.client.login(username="admin@example.com", password="testpass123")

    def test_export_action_bypasses_confirmation(self):
        job = _failed_job("export")
        response = self.client.post(
            reverse("admin:core_backgroundjob_changelist"),
            {
                "action": "export_data",
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(job.pk)],
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("confirm-action", response.get("Location", ""))

    def test_delete_selected_requires_and_honors_confirmation(self):
        invitation = AdminInvitation.objects.create(
            email="delete@example.com",
            token=AdminInvitation.generate_token(),
            expires_at=timezone.now() + timezone.timedelta(days=1),
        )
        changelist = reverse("admin:authn_admininvitation_changelist")
        response = self.client.post(
            changelist,
            {
                "action": "delete_selected",
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(invitation.pk)],
            },
        )
        self.assertEqual(response.status_code, 302)
        self.assertIn("confirm-action", response.url)

        confirm_url = reverse("admin:authn_admininvitation_confirm_action")
        response = self.client.get(confirm_url)
        self.assertContains(response, "Delete selected Admin Invitations")
        self.client.post(
            confirm_url,
            _confirm_data(
                self.client,
                INVITATION_ACTION_SESSION_KEY,
                "Admin Invitation",
            ),
        )

        self.assertFalse(AdminInvitation.objects.filter(pk=invitation.pk).exists())
