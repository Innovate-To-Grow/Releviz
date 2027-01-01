from django.test import override_settings

from apps.core.tests.middleware_security.fixtures import CSPHeaderCase


class PolicyTests(CSPHeaderCase):
    def test_adds_report_only_header(self):
        response, header = self._header()
        self.assertIn("Content-Security-Policy-Report-Only", response)
        self.assertNotIn("Content-Security-Policy", response)
        self.assertTrue(header, "Report-only header must be non-empty")

    @override_settings(FRONTEND_URL="")
    def test_frame_src_defaults_to_same_origin(self):
        _, header = self._header()
        directives = {
            part.strip().split(" ", 1)[0]: part.strip()
            for part in header.split(";")
            if part.strip()
        }

        self.assertEqual(directives["frame-src"], "frame-src 'self'")

    def test_reports_violations_to_local_endpoint(self):
        _, header = self._header()
        self.assertIn("report-uri /csp-report/", header)

    def test_script_src_allows_admin_material_web_dependencies(self):
        _, header = self._header()
        self.assertIn("script-src 'self'", header)
        self.assertIn("https://cdn.jsdelivr.net", header)
        self.assertNotIn("https://esm.run", header)

    @override_settings(
        STATIC_URL="https://static.example.test/static/",
        MEDIA_URL="https://media.example.test/media/",
        FRONTEND_URL="https://frontend.example.test/app/",
        CSP_FRAME_SOURCES=("'self'", "https://video.example.test"),
        CSP_STYLE_SOURCES=("'self'", "https://fonts.googleapis.com"),
        CSP_FONT_SOURCES=("'self'", "data:", "https://fonts.gstatic.com"),
        CSP_CONNECT_SOURCES=(
            "'self'",
            "https://fonts.googleapis.com",
            "https://fonts.gstatic.com",
        ),
    )
    def test_allows_exact_storage_and_font_origins(self):
        _, header = self._header()

        self.assertIn("https://static.example.test", header)
        self.assertIn("https://media.example.test", header)
        self.assertIn("style-src 'self' https://fonts.googleapis.com", header)
        self.assertIn("font-src 'self' data: https://fonts.gstatic.com", header)
        self.assertIn(
            "frame-src 'self' https://video.example.test https://frontend.example.test",
            header,
        )
        self.assertIn(
            "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com https://frontend.example.test",
            header,
        )
        self.assertNotIn("img-src 'self' data: https:", header)

    @override_settings(
        STATIC_URL="https://user:secret@static.example.test:8443/static/",
        MEDIA_URL="/media/",
    )
    def test_asset_origins_never_expose_url_credentials(self):
        _, header = self._header()

        self.assertIn("https://static.example.test:8443", header)
        self.assertNotIn("user", header)
        self.assertNotIn("secret", header)

    def test_disables_inline_script_handlers_without_broad_script_exception(self):
        _, header = self._header()
        directives = {
            part.strip().split(" ", 1)[0]: part.strip()
            for part in header.split(";")
            if part.strip()
        }

        self.assertEqual(directives["script-src-attr"], "script-src-attr 'none'")
        self.assertNotIn("'unsafe-inline'", directives["script-src"])
        self.assertNotIn("'unsafe-eval'", directives["script-src"])
        self.assertNotIn("'unsafe-inline'", directives["style-src"])
        # This intentionally narrow compatibility rule supports style=""
        # attributes emitted by Django Admin/Unfold and vendored widgets.
        self.assertEqual(directives["style-src-attr"], "style-src-attr 'unsafe-inline'")
