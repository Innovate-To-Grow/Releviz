from django.contrib import admin
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .fixtures import TokenAdminCase


class TokenAccessTests(TokenAdminCase):
    def test_admins_with_empty_or_unrelated_grants_can_view_token_lists_and_details(self):
        for user in (self.allowed, self.legacy_admin):
            self.client.force_login(user)
            for model, obj in (
                (OutstandingToken, self.token),
                (BlacklistedToken, self.blacklisted),
            ):
                with self.subTest(user=user, model=model):
                    self.assertEqual(
                        self.client.get(self._url(model, "changelist")).status_code, 200
                    )
                    self.assertEqual(
                        self.client.get(self._url(model, "change", obj)).status_code, 200
                    )

    def test_ordinary_and_inactive_members_cannot_view_token_lists_or_details(self):
        for user in (self.denied, self.inactive_admin):
            self.client.force_login(user)
            for model, obj in (
                (OutstandingToken, self.token),
                (BlacklistedToken, self.blacklisted),
            ):
                with self.subTest(user=user, model=model):
                    for url in (self._url(model, "changelist"), self._url(model, "change", obj)):
                        response = self.client.get(url)
                        self.assertEqual(response.status_code, 302)
                        self.assertIn("/admin/login/", response["Location"])

    def test_app_index_permissions_follow_admin_role(self):
        for user, allowed in (
            (self.allowed, True),
            (self.legacy_admin, True),
            (self.superuser, True),
            (self.denied, False),
            (self.inactive_admin, False),
        ):
            for model in (OutstandingToken, BlacklistedToken):
                with self.subTest(user=user, model=model):
                    model_admin = admin.site._registry[model]
                    request = self._request(user)
                    self.assertEqual(model_admin.has_module_permission(request), allowed)
                    self.assertEqual(model_admin.has_view_permission(request), allowed)

    def test_outstanding_tokens_remain_read_only_for_all_admins(self):
        model_admin = admin.site._registry[OutstandingToken]
        for user in (self.allowed, self.superuser):
            with self.subTest(user=user):
                self.client.force_login(user)
                self.assertEqual(
                    self.client.get(self._url(OutstandingToken, "add")).status_code, 403
                )
                self.assertEqual(
                    self.client.post(self._url(OutstandingToken, "add"), {}).status_code, 403
                )
                self.assertEqual(
                    self.client.post(
                        self._url(OutstandingToken, "change", self.token),
                        {"token": "tampered", "jti": "tampered", "_save": "Save"},
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    self.client.post(
                        self._url(OutstandingToken, "delete", self.token), {"post": "yes"}
                    ).status_code,
                    403,
                )
                request = self._request(user)
                self.assertEqual(model_admin.get_actions(request), {})
                self.assertEqual(
                    set(model_admin.get_readonly_fields(request, self.token)),
                    {field.name for field in OutstandingToken._meta.fields},
                )
                self.token.refresh_from_db()
                self.assertEqual(self.token.token, "original-token-value")
                self.assertEqual(self.token.jti, "test-outstanding-token")
                self.assertEqual(OutstandingToken.objects.count(), 1)

    def test_outstanding_token_change_permission_preserves_safe_method_restriction(self):
        model_admin = admin.site._registry[OutstandingToken]
        for user in (self.allowed, self.denied, self.superuser, self.inactive_admin):
            for method in ("get", "head", "post", "put", "patch", "delete"):
                with self.subTest(user=user, method=method):
                    expected = user.is_active and user.is_staff and method in ("get", "head")
                    self.assertEqual(
                        model_admin.has_change_permission(self._request(user, method), self.token),
                        expected,
                    )
