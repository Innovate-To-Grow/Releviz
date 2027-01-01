"""End-to-end coverage of the single full-access admin role."""

from django.contrib import admin
from django.contrib.auth.models import Permission
from django.test import TestCase
from django.urls import reverse

from apps.core.tests.support.members import make_admin, make_member, make_superuser

CORE_URL = "/admin/core/awscredentialconfig/"
AUTHN_URL = "/admin/authn/member/"


class AdminAccessIntegrationTest(TestCase):
    def test_staff_with_legacy_grant_sees_other_apps(self):
        user = make_admin(apps=["core"], email="core-admin@example.com")
        self.client.force_login(user)
        self.assertEqual(self.client.get(CORE_URL).status_code, 200)
        self.assertEqual(self.client.get(AUTHN_URL).status_code, 200)

    def test_staff_without_grants_can_load_index_and_models(self):
        user = make_admin(apps=[], email="empty-admin@example.com")
        self.client.force_login(user)
        self.assertEqual(self.client.get("/admin/").status_code, 200)
        self.assertEqual(self.client.get(CORE_URL).status_code, 200)
        self.assertEqual(self.client.get(AUTHN_URL).status_code, 200)

    def test_read_only_model_renders_branded_403_with_generic_reason(self):
        # Django's own admin gate raises a bare PermissionDenied, so the page
        # falls back to a generic sentence instead of an empty paragraph.
        user = make_admin(apps=[], email="empty-admin@example.com")
        self.client.force_login(user)
        response = self.client.get(reverse("admin:token_blacklist_outstandingtoken_add"))
        self.assertEqual(response.status_code, 403)
        self.assertTemplateUsed(response, "403.html")
        self.assertContains(response, "Permission denied", status_code=403)
        self.assertContains(
            response, "You do not have permission to perform this action.", status_code=403
        )
        self.assertContains(response, 'href="/admin/"', status_code=403)

    def test_superuser_sees_everything(self):
        user = make_superuser(email="master@example.com")
        self.client.force_login(user)
        self.assertEqual(self.client.get(CORE_URL).status_code, 200)
        self.assertEqual(self.client.get(AUTHN_URL).status_code, 200)

    def test_ordinary_and_inactive_members_cannot_open_admin(self):
        users = (
            make_member(email="ordinary@example.com", admin_apps=["core", "authn"]),
            make_admin(email="inactive@example.com", is_active=False),
        )
        for user in users:
            self.client.force_login(user)
            for url in ("/admin/", CORE_URL, AUTHN_URL):
                with self.subTest(user=user.pk, url=url):
                    response = self.client.get(url)
                    self.assertEqual(response.status_code, 302)
                    self.assertIn("/admin/login/", response["Location"])


class RegisteredAdminAccessIntegrationTest(TestCase):
    def test_admins_with_empty_or_narrow_legacy_grants_open_every_model(self):
        for index, grants in enumerate(([], ["authn"])):
            user = make_admin(apps=grants, email=f"admin-{index}@example.com")
            self.client.force_login(user)
            for model in admin.site._registry:
                opts = model._meta
                with self.subTest(grants=grants, model=opts.label_lower):
                    response = self.client.get(
                        reverse(f"admin:{opts.app_label}_{opts.model_name}_changelist"),
                        follow=True,
                    )
                    self.assertEqual(response.status_code, 200)

    def test_superuser_opens_every_registered_model_page_without_app_grants(self):
        self.client.force_login(make_superuser())
        for model in admin.site._registry:
            opts = model._meta
            with self.subTest(model=opts.label_lower):
                response = self.client.get(
                    reverse(f"admin:{opts.app_label}_{opts.model_name}_changelist"),
                    follow=True,
                )
                self.assertEqual(response.status_code, 200)

    def test_admin_without_app_grants_can_open_scheduling_and_mail_add_pages(self):
        self.client.force_login(make_admin(apps=[]))
        for app_label in ("scheduling", "mail"):
            for model in admin.site._registry:
                opts = model._meta
                if opts.app_label != app_label:
                    continue
                with self.subTest(model=opts.label_lower):
                    response = self.client.get(
                        reverse(f"admin:{opts.app_label}_{opts.model_name}_add")
                    )
                    self.assertEqual(response.status_code, 200)

    def test_legacy_model_permissions_do_not_grant_nonstaff_admin_access(self):
        user = make_member(admin_apps=["scheduling", "mail"])
        user.user_permissions.set(
            Permission.objects.filter(content_type__app_label__in=["scheduling", "mail"])
        )
        self.client.force_login(user)
        for model in admin.site._registry:
            opts = model._meta
            if opts.app_label not in ("scheduling", "mail"):
                continue
            for action in ("changelist", "add"):
                with self.subTest(model=opts.label_lower, action=action):
                    url = reverse(f"admin:{opts.app_label}_{opts.model_name}_{action}")
                    response = self.client.get(url)
                    self.assertEqual(response.status_code, 302)
                    self.assertIn("/admin/login/", response["Location"])
