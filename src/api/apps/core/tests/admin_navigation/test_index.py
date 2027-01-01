from django.test import TestCase
from django.urls import reverse

from apps.core.tests.support.members import make_superuser


class AdminIndexNavigationTest(TestCase):
    def setUp(self):
        self.admin_user = make_superuser()
        self.client.login(username="admin@example.com", password="testpass123")

    def test_admin_index_uses_sidebar_navigation_groups(self):
        response = self.client.get(reverse("admin:index"))

        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, "admin/index.html")
        self.assertContains(response, "Scheduling")
        self.assertContains(response, "Email Delivery")
        self.assertContains(response, "Members &amp; Authentication", html=True)
        self.assertContains(response, "Site Settings")
        self.assertContains(response, "Events")
        self.assertContains(response, "Members")
        self.assertNotContains(response, "Models in the Administration application")

    def test_members_render_as_admin_tabs(self):
        url = reverse("admin:authn_member_changelist")
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'id="tabs-items"')
        self.assertContains(response, 'href="/admin/authn/member/"')

    def test_member_detail_page_renders_current_fieldset_tabs(self):
        member_model = __import__("django.contrib.auth").contrib.auth.get_user_model()
        member = member_model.objects.create_user(
            email="member@example.com", password="testpass123"
        )

        url = reverse("admin:authn_member_change", args=[member.pk])
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "member_form")
        self.assertIn("x-data=\"{ activeTab: 'general', }\"", response.content.decode())

    def test_email_providers_page_render_as_admin_tabs(self):
        url = reverse("admin:mail_emailproviderconfig_changelist")
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'id="tabs-items"')
        self.assertContains(response, 'href="/admin/mail/emailproviderconfig/"')

    def test_scheduling_pages_render_as_admin_tabs(self):
        for url, active_href in (
            (reverse("admin:scheduling_event_changelist"), "/admin/scheduling/event/"),
            (reverse("admin:scheduling_participant_changelist"), "/admin/scheduling/participant/"),
        ):
            with self.subTest(url=url):
                response = self.client.get(url)

                self.assertEqual(response.status_code, 200)
                self.assertContains(response, 'id="tabs-items"')
                self.assertContains(response, 'href="/admin/scheduling/event/"')
                self.assertContains(response, 'href="/admin/scheduling/participant/"')
                self.assertContains(response, f'href="{active_href}" class="active"')
