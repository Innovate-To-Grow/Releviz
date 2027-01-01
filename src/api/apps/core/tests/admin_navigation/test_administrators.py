from django.test import TestCase
from django.urls import reverse

from apps.core.tests.support.members import make_admin, make_superuser


class AdministratorNavigationTest(TestCase):
    def test_administrators_see_every_section_regardless_of_legacy_app_grants(self):
        for index, grants in enumerate(([], ["core"], ["authn"])):
            self.client.force_login(make_admin(apps=grants, email=f"admin-{index}@example.com"))
            response = self.client.get(reverse("admin:index"))
            self.assertEqual(response.status_code, 200)
            for url in (
                "/admin/scheduling/event/",
                "/admin/mail/emailproviderconfig/",
                "/admin/authn/member/",
                "/admin/core/awscredentialconfig/",
            ):
                with self.subTest(grants=grants, url=url):
                    self.assertContains(response, f'href="{url}"')
                    self.assertEqual(self.client.get(url).status_code, 200)

    def test_administrator_without_app_grants_sees_both_site_settings_tabs(self):
        self.client.force_login(make_admin())
        aws_url = reverse("admin:core_awscredentialconfig_changelist")
        rsa_url = reverse("admin:authn_rsakeypair_changelist")

        for url in (aws_url, rsa_url):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertContains(response, f'href="{rsa_url}"')
                self.assertContains(response, f'href="{aws_url}"')
                self.assertNotContains(response, "/admin/authn/emailauthchallenge/")

    def test_superuser_sees_both_site_settings_tabs(self):
        self.client.force_login(make_superuser())
        response = self.client.get(reverse("admin:core_awscredentialconfig_changelist"))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'href="/admin/core/awscredentialconfig/"')
        self.assertContains(response, 'href="/admin/authn/rsakeypair/"')
