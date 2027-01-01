import json
from unittest.mock import patch

from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.core.middleware.csp_report import _csp_report_rate_limited, csp_report


@override_settings(
    CSP_REPORT_RATE_LIMIT=2,
    CSP_REPORT_RATE_WINDOW_SECONDS=60,
)
class ContentSecurityPolicyReportEdgeTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    @override_settings(NUM_PROXIES=1)
    @patch("apps.core.middleware.csp_report.cache.incr", return_value=2)
    @patch("apps.core.middleware.csp_report.cache.add", return_value=False)
    def test_forwarded_client_identity_uses_last_proxy_value(self, cache_add, _cache_incr):
        request = self.factory.post("/csp-report/", HTTP_X_FORWARDED_FOR="client, proxy")

        self.assertFalse(_csp_report_rate_limited(request))
        self.assertIn("csp-report-rate:", cache_add.call_args.args[0])

    @override_settings(NUM_PROXIES=1)
    @patch("apps.core.middleware.csp_report.cache.add", return_value=True)
    def test_empty_forwarded_parts_fall_back_to_remote_address(self, cache_add):
        request = self.factory.post(
            "/csp-report/",
            HTTP_X_FORWARDED_FOR=" , ",
            REMOTE_ADDR="192.0.2.1",
        )

        self.assertFalse(_csp_report_rate_limited(request))
        cache_add.assert_called_once()

    @patch(
        "apps.core.middleware.csp_report.cache.add",
        side_effect=RuntimeError("cache unavailable"),
    )
    @patch("apps.core.middleware.csp_report.logger.exception")
    def test_cache_failure_does_not_block_reports(self, log_exception, _cache_add):
        request = self.factory.post("/csp-report/", REMOTE_ADDR="192.0.2.1")

        self.assertFalse(_csp_report_rate_limited(request))
        log_exception.assert_called_once_with("Unable to apply CSP report rate limit")

    @patch("apps.core.middleware.csp_report._csp_report_rate_limited", return_value=False)
    def test_invalid_content_length_falls_back_to_bounded_body_read(self, _limited):
        request = self.factory.post(
            "/csp-report/",
            data=json.dumps({"csp-report": {"violated-directive": "script-src"}}),
            content_type="application/json",
        )
        request.META["CONTENT_LENGTH"] = "invalid"

        self.assertEqual(csp_report(request).status_code, 204)

    @patch("apps.core.middleware.csp_report._csp_report_rate_limited", return_value=False)
    @patch("apps.core.middleware.csp_report.logger.warning")
    def test_ipv6_and_malformed_urls_are_sanitized_without_failure(self, warning, _limited):
        request = self.factory.post(
            "/csp-report/",
            data=json.dumps(
                {
                    "csp-report": {
                        "violated-directive": "frame-src",
                        "document-uri": "https://[2001:db8::1]/invite/secret?token=hidden",
                        "source-file": "http://[",
                    }
                }
            ),
            content_type="application/json",
        )

        self.assertEqual(csp_report(request).status_code, 204)
        logged_args = warning.call_args.args
        self.assertIn("https://[2001:db8::1]/invite/<redacted>", logged_args)
        self.assertIn("http://[", logged_args)
