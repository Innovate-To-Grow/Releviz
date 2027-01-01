"""End-to-end coverage of the single full-access admin role."""

from unittest.mock import patch

from django.test import TestCase
from django.urls import reverse

from apps.core.tests.support.members import make_admin, make_member
from apps.mail.models import EmailProviderConfig
from apps.scheduling.models import Event, ParticipantGroup

CORE_URL = "/admin/core/awscredentialconfig/"
AUTHN_URL = "/admin/authn/member/"


class AdminActionsIntegrationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.scheduler = make_admin(apps=[], email="scheduler@example.com")
        cls.mail_admin = make_admin(apps=["authn"], email="mail-admin@example.com")
        cls.event = Event.objects.create(
            code="ADMIN-ACCESS", name="Admin access test", organizer=cls.scheduler
        )
        cls.provider = EmailProviderConfig.objects.create(
            name="Test provider", from_email="sender@example.com"
        )

    def test_scheduling_admin_can_create_edit_and_delete_a_group(self):
        self.client.force_login(self.scheduler)
        response = self.client.post(
            reverse("admin:scheduling_participantgroup_add"),
            {"event": self.event.pk, "name": "New group", "_save": "Save"},
        )
        self.assertEqual(response.status_code, 302)
        group = ParticipantGroup.objects.get(event=self.event, name="New group")
        change_url = reverse("admin:scheduling_participantgroup_change", args=[group.pk])
        self.assertEqual(self.client.get(change_url).status_code, 200)
        response = self.client.post(
            change_url, {"event": self.event.pk, "name": "Updated group", "_save": "Save"}
        )
        self.assertEqual(response.status_code, 302)
        group.refresh_from_db()
        self.assertEqual(group.name, "Updated group")
        delete_url = reverse("admin:scheduling_participantgroup_delete", args=[group.pk])
        self.assertEqual(self.client.get(delete_url).status_code, 200)
        self.assertEqual(self.client.post(delete_url, {"post": "yes"}).status_code, 302)
        self.assertFalse(ParticipantGroup.objects.filter(pk=group.pk).exists())

    def test_admin_with_unrelated_legacy_grant_can_modify_and_delete_scheduling_records(self):
        group = ParticipantGroup.objects.create(event=self.event, name="Existing group")
        self.client.force_login(self.mail_admin)
        change_url = reverse("admin:scheduling_participantgroup_change", args=[group.pk])
        delete_url = reverse("admin:scheduling_participantgroup_delete", args=[group.pk])
        self.assertEqual(self.client.get(change_url).status_code, 200)
        self.assertEqual(
            self.client.post(
                change_url, {"event": self.event.pk, "name": "Changed", "_save": "Save"}
            ).status_code,
            302,
        )
        group.refresh_from_db()
        self.assertEqual(group.name, "Changed")
        self.assertEqual(self.client.post(delete_url, {"post": "yes"}).status_code, 302)
        self.assertFalse(ParticipantGroup.objects.filter(pk=group.pk).exists())

    def test_ordinary_member_cannot_modify_or_delete_scheduling_records(self):
        group = ParticipantGroup.objects.create(event=self.event, name="Protected group")
        user = make_member(email="ordinary@example.com", admin_apps=["scheduling"])
        self.client.force_login(user)
        for action, data in (
            ("change", {"event": self.event.pk, "name": "Changed", "_save": "Save"}),
            ("delete", {"post": "yes"}),
        ):
            with self.subTest(action=action):
                url = reverse(f"admin:scheduling_participantgroup_{action}", args=[group.pk])
                response = self.client.post(url, data)
                self.assertEqual(response.status_code, 302)
                self.assertIn("/admin/login/", response["Location"])
        group.refresh_from_db()
        self.assertEqual(group.name, "Protected group")

    @patch("apps.mail.admin.configuration.send_email_message")
    def test_mail_admin_can_open_and_submit_test_email_action(self, send_email):
        self.client.force_login(self.mail_admin)
        url = "/admin/mail/emailproviderconfig/send-test-email/"
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(
            self.client.post(url, {"recipient": "recipient@example.com"}).status_code, 302
        )
        send_email.assert_called_once()
        self.assertEqual(send_email.call_args.kwargs["recipients"], ["recipient@example.com"])
        self.provider.refresh_from_db()
        self.assertIsNotNone(self.provider.last_tested_at)

    @patch("apps.mail.admin.configuration.send_email_message")
    def test_test_email_action_rejects_inactive_and_demoted_admins(self, send_email):
        url = "/admin/mail/emailproviderconfig/send-test-email/"
        self.scheduler.is_active = False
        self.scheduler.save(update_fields=["is_active"])
        self.mail_admin.is_staff = False
        self.mail_admin.save(update_fields=["is_staff"])
        for user in (self.scheduler, self.mail_admin):
            self.client.force_login(user)
            with self.subTest(user=user.pk):
                for response in (
                    self.client.get(url),
                    self.client.post(url, {"recipient": "recipient@example.com"}),
                ):
                    self.assertEqual(response.status_code, 302)
                    self.assertIn("/admin/login/", response["Location"])
        send_email.assert_not_called()
        self.provider.refresh_from_db()
        self.assertIsNone(self.provider.last_tested_at)
