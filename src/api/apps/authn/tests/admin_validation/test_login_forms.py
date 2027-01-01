from __future__ import annotations

from unittest.mock import patch

from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings


class UnfoldContextTests(SimpleTestCase):
    def test_get_unfold_context_returns_empty_without_each_context(self):
        """Site without each_context returns {}."""
        from apps.authn.endpoints.admin import invitation

        request = RequestFactory().get("/")

        class _Site:
            pass

        with patch.object(invitation.admin, "site", _Site()):
            ctx = invitation._get_unfold_context(request)
        self.assertEqual(ctx, {})


@override_settings(ROOT_URLCONF="config.urls")
class AdminPasswordFormInvalidTests(TestCase):
    def setUp(self):
        from django.core.cache import cache

        cache.clear()

    def tearDown(self):
        from django.core.cache import cache

        cache.clear()

    def test_password_step_invalid_form_rerenders(self):
        """Invalid AdminPasswordForm (no password) re-renders password step."""
        response = self.client.post(
            "/admin/login/",
            {"mode": "password", "email": "someone@example.com"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["step"], "password")
        self.assertFalse(response.wsgi_request.user.is_authenticated)


@override_settings(ROOT_URLCONF="config.urls")
class AdminEmailCodeStateMissingTests(TestCase):
    def setUp(self):
        from django.core.cache import cache

        cache.clear()

    def tearDown(self):
        from django.core.cache import cache

        cache.clear()

    def test_code_step_without_email_state_falls_back_to_email(self):
        """Code step with empty email/member_id clears session, shows email form."""
        session = self.client.session
        session["admin_login_step"] = "code"
        session["admin_login_email"] = ""
        session.save()

        response = self.client.post(
            "/admin/login/",
            {"code": "123456"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["step"], "email")
        self.assertNotIn("admin_login_step", self.client.session)
