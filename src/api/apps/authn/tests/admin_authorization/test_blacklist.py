from django.contrib import admin
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .fixtures import TokenAdminCase


class BlacklistTests(TokenAdminCase):
    def test_blacklist_add_change_and_delete_permissions_require_admin_role(self):
        model_admin = admin.site._registry[BlacklistedToken]
        for user, allowed in (
            (self.allowed, True),
            (self.legacy_admin, True),
            (self.superuser, True),
            (self.denied, False),
            (self.inactive_admin, False),
        ):
            with self.subTest(user=user):
                request = self._request(user, "post")
                self.assertEqual(model_admin.has_add_permission(request), allowed)
                self.assertEqual(
                    model_admin.has_change_permission(request, self.blacklisted), allowed
                )
                self.assertEqual(
                    model_admin.has_delete_permission(request, self.blacklisted), allowed
                )
                self.assertEqual("delete_selected" in model_admin.get_actions(request), allowed)

    def test_admin_without_grants_can_blacklist_and_remove_token(self):
        self.client.force_login(self.allowed)
        self.blacklisted.delete()
        response = self.client.post(
            self._url(BlacklistedToken, "add"), {"token": self.token.pk, "_save": "Save"}
        )
        self.assertEqual(response.status_code, 302)
        blacklisted = BlacklistedToken.objects.get(token=self.token)
        response = self.client.post(
            self._url(BlacklistedToken, "change", blacklisted),
            {"token": self.token.pk, "_save": "Save"},
        )
        self.assertEqual(response.status_code, 302)
        response = self.client.post(
            self._url(BlacklistedToken, "delete", blacklisted), {"post": "yes"}
        )
        self.assertEqual(response.status_code, 302)
        self.assertFalse(BlacklistedToken.objects.exists())
        self.assertTrue(OutstandingToken.objects.filter(pk=self.token.pk).exists())

    def test_ordinary_member_cannot_modify_blacklist(self):
        self.client.force_login(self.denied)
        for action, obj, data in (
            ("add", None, {"token": self.token.pk, "_save": "Save"}),
            ("change", self.blacklisted, {"token": self.token.pk, "_save": "Save"}),
            ("delete", self.blacklisted, {"post": "yes"}),
            (
                "changelist",
                None,
                {
                    "action": "delete_selected",
                    "_selected_action": [self.blacklisted.pk],
                    "post": "yes",
                },
            ),
        ):
            with self.subTest(action=action):
                response = self.client.post(self._url(BlacklistedToken, action, obj), data)
                self.assertEqual(response.status_code, 302)
                self.assertIn("/admin/login/", response["Location"])
        self.assertTrue(BlacklistedToken.objects.filter(pk=self.blacklisted.pk).exists())
