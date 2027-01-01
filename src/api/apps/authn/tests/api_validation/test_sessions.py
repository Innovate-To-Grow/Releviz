from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from django.conf import settings
from django.test import RequestFactory, TestCase
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.support.members import member_with_optional_contact


class SessionAndTokenViewBranchTests(APITestCase):
    def setUp(self):
        self.member = member_with_optional_contact(email="sessions@example.com", is_active=True)
        self.client.force_authenticate(self.member)

    def test_invalid_refresh_cookie_is_not_current_and_invalid_session_id_is_rejected(self):
        from apps.authn.endpoints.sessions.sessions import _current_refresh_jti

        request = SimpleNamespace(
            COOKIES={settings.AUTH_REFRESH_COOKIE_NAME: "invalid"},
            data={},
        )
        with patch(
            "apps.authn.endpoints.sessions.sessions.get_refresh_token_from_request",
            return_value="invalid",
        ):
            self.assertEqual(_current_refresh_jti(request), "")

        response = self.client.delete(
            "/authn/sessions/", {"sessionId": "not-a-number"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_refresh_for_now_inactive_member_is_rejected(self):
        from apps.authn.endpoints.sessions.token import PublicTokenRefreshView

        refresh = RefreshToken.for_user(self.member)
        self.member.is_active = False
        self.member.save(update_fields=["is_active"])
        serializer = SimpleNamespace(
            is_valid=lambda **_kwargs: True,
            validated_data={"access": str(refresh.access_token)},
        )
        with patch.object(PublicTokenRefreshView, "get_serializer", return_value=serializer):
            response = self.client.post("/authn/refresh/", {"refresh": str(refresh)}, format="json")
        self.assertEqual(response.status_code, 401)
        self.assertIn("No active account", response.data["detail"])


class ChangePasswordIgnoresSuppliedRefreshTests(TestCase):
    def test_unparseable_refresh_token_is_ignored_and_password_still_changes(self):
        """Every session is revoked wholesale, so the body's refresh value is irrelevant."""
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import RefreshToken

        member = Member.objects.create_user(
            first_name="CP", last_name="User", password="OldPass123!", is_active=True
        )
        ContactEmail.objects.create(
            member=member, email_address="cp@example.com", email_type="primary", verified=True
        )
        live_session = RefreshToken.for_user(member)
        client = APIClient()
        client.force_authenticate(member)

        with (
            patch(
                "apps.authn.serializers.account.change_password.ChangePasswordSerializer.is_valid",
                return_value=True,
            ),
            patch(
                "apps.authn.serializers.account.change_password.ChangePasswordSerializer.validated_data",
                new={"_decrypted_new_password": "BrandNewPass123!"},
                create=True,
            ),
        ):
            response = client.post(
                "/authn/change-password/",
                {"refresh": "not-a-valid-jwt-token"},
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("access", response.data)
        member.refresh_from_db()
        self.assertTrue(member.check_password("BrandNewPass123!"))
        # The genuine session was revoked even though the body's token was junk.
        refreshed = client.post("/authn/refresh/", {"refresh": str(live_session)}, format="json")
        self.assertEqual(refreshed.status_code, 401)


class AdminLoginHelperBranchTests(TestCase):
    def test_state_without_member_and_hidden_code_without_member(self):
        from apps.authn.endpoints.admin import login_helpers

        request = RequestFactory().get("/admin/login/")
        request.session = {}
        login_helpers.set_admin_login_state(
            request,
            step="email",
            email="user@example.com",
            member_id=None,
        )
        self.assertNotIn(login_helpers._SESSION_MEMBER_ID, request.session)

        request.session[login_helpers._SESSION_HIDE_EMAIL] = True
        with (
            patch.object(login_helpers.admin.site, "each_context", return_value={}),
            patch.object(login_helpers, "render", return_value="rendered") as render,
        ):
            result = login_helpers.render_admin_login(
                request,
                form=object(),
                step="code",
                email="hidden@example.com",
            )
        self.assertEqual(result, "rendered")
        self.assertEqual(render.call_args.args[2]["code_recipient_name"], "")


class ViewHelperBranchTests(TestCase):
    def test_auth_success_response_without_request_skips_origin_check(self):
        from apps.authn.endpoints.sessions.responses import auth_success_response

        with patch(
            "apps.authn.endpoints.sessions.responses.enforce_cookie_request_origin"
        ) as enforce:
            response = auth_success_response({"refresh": "refresh-token", "value": 1})
        self.assertEqual(response.data, {"value": 1})
        enforce.assert_not_called()
