import re

from django.conf import settings
from django.http import HttpResponse
from django.test import Client, override_settings

from apps.core.middleware import ContentSecurityPolicyMiddleware
from apps.core.tests.middleware_security.fixtures import CSPHeaderCase


class EnforcementTests(CSPHeaderCase):
    def test_preserves_explicit_frame_exemption(self):
        def _embeddable_view(_request):
            response = HttpResponse("embeddable")
            response.xframe_options_exempt = True
            return response

        response = ContentSecurityPolicyMiddleware(_embeddable_view)(
            self.factory.get("/cms/embed/example/")
        )

        self.assertNotIn("frame-ancestors", response["Content-Security-Policy-Report-Only"])

    def test_does_not_overwrite_existing_enforcing_header(self):
        def _view_with_enforcing(_request):
            from django.http import HttpResponse

            response = HttpResponse("ok")
            response["Content-Security-Policy"] = "default-src 'none'"
            return response

        mw = ContentSecurityPolicyMiddleware(_view_with_enforcing)
        response = mw(self.factory.get("/"))
        self.assertEqual(response["Content-Security-Policy"], "default-src 'none'")
        self.assertNotIn("Content-Security-Policy-Report-Only", response)

    @override_settings(CSP_REPORT_ONLY=False)
    def test_can_promote_to_enforcing_header(self):
        response, _ = self._header()

        self.assertIn("Content-Security-Policy", response)
        self.assertNotIn("Content-Security-Policy-Report-Only", response)

    @override_settings(
        CSP_REPORT_ONLY=False,
        MIDDLEWARE=[*settings.MIDDLEWARE, "apps.core.middleware.ContentSecurityPolicyMiddleware"],
    )
    def test_enforcing_policy_renders_admin_login_with_nonces(self):
        response = Client().get("/admin/login/")

        self.assertEqual(response.status_code, 200)
        header = response["Content-Security-Policy"]
        nonce_match = re.search(r"'nonce-([^']+)'", header)
        self.assertIsNotNone(nonce_match)
        nonce = nonce_match.group(1)
        html = response.content.decode()
        inline_scripts = [
            tag
            for tag in re.findall(r"<script\b[^>]*>", html, flags=re.IGNORECASE)
            if not re.search(r"\bsrc\s*=", tag, flags=re.IGNORECASE)
        ]
        style_elements = re.findall(r"<style\b[^>]*>", html, flags=re.IGNORECASE)
        self.assertTrue(style_elements)
        self.assertTrue(
            all(f'nonce="{nonce}"' in tag for tag in [*inline_scripts, *style_elements])
        )
        self.assertNotRegex(html, r"\son[a-z]+\s*=\s*[\"']")
        self.assertNotIn("'unsafe-eval'", header)
        self.assertIn("/static/admin/js/releviz-admin-theme-runtime.js", html)
        self.assertLess(
            html.index("/static/unfold/js/htmx/htmx.js"),
            html.index("/static/unfold/js/app.js"),
        )
