import re

from django.http import HttpResponse

from apps.core.middleware import ContentSecurityPolicyMiddleware
from apps.core.tests.middleware_security.fixtures import CSPHeaderCase


class NoncesTests(CSPHeaderCase):
    def test_nonces_only_trusted_vendor_styles_without_blessing_injected_markup(self):
        def _html_view(_request):
            return HttpResponse(
                '<html><head><style id="unfold-theme-colors">:root{--ok:green}</style>'
                "<style>.injected{color:red}</style></head>"
                "<body><script>window.injected=true</script></body></html>"
            )

        response = ContentSecurityPolicyMiddleware(_html_view)(self.factory.get("/admin/"))
        header = response["Content-Security-Policy-Report-Only"]
        match = re.search(r"'nonce-([^']+)'", header)
        self.assertIsNotNone(match)
        nonce = match.group(1)
        html = response.content.decode()

        self.assertEqual(html.count(f'nonce="{nonce}"'), 1)
        self.assertIn(f'<style id="unfold-theme-colors" nonce="{nonce}">', html)
        self.assertIn("<style>.injected{color:red}</style>", html)
        self.assertIn("<script>window.injected=true</script>", html)

    def test_preserves_explicit_style_nonce(self):
        def _html_view(_request):
            return HttpResponse(
                '<style id="unfold-theme-colors" nonce="template-nonce">.ok{display:block}</style>'
            )

        response = ContentSecurityPolicyMiddleware(_html_view)(self.factory.get("/"))

        self.assertIn('nonce="template-nonce"', response.content.decode())
        self.assertEqual(response.content.decode().count("nonce="), 1)

    def test_vendor_style_rewrite_updates_content_length(self):
        def _html_view(_request):
            response = HttpResponse('<style id="unfold-theme-colors">.ok{display:block}</style>')
            response["Content-Length"] = str(len(response.content))
            return response

        response = ContentSecurityPolicyMiddleware(_html_view)(self.factory.get("/"))

        self.assertIn("nonce=", response.content.decode())
        self.assertEqual(int(response["Content-Length"]), len(response.content))

    def test_nonces_unfold_changelist_compatibility_style(self):
        def _html_view(_request):
            return HttpResponse(
                "<style>\n  #changelist table thead th:first-child {width: inherit}\n</style>"
            )

        response = ContentSecurityPolicyMiddleware(_html_view)(self.factory.get("/admin/example/"))
        nonce = re.search(
            r"'nonce-([^']+)'",
            response["Content-Security-Policy-Report-Only"],
        ).group(1)

        self.assertIn(f'<style nonce="{nonce}">', response.content.decode())

    def test_nonce_is_unique_per_response(self):
        _, first_header = self._header()
        _, second_header = self._header()
        first_nonce = re.search(r"'nonce-([^']+)'", first_header)
        second_nonce = re.search(r"'nonce-([^']+)'", second_header)

        self.assertIsNotNone(first_nonce)
        self.assertIsNotNone(second_nonce)
        self.assertNotEqual(first_nonce.group(1), second_nonce.group(1))

    def test_does_not_rewrite_non_html_responses(self):
        def _json_view(_request):
            return HttpResponse(
                '{"script":"<script>bad()</script>"}', content_type="application/json"
            )

        response = ContentSecurityPolicyMiddleware(_json_view)(self.factory.get("/api/"))

        self.assertNotIn("nonce=", response.content.decode())
