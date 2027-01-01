from types import SimpleNamespace
from unittest.mock import patch

from django.http import HttpResponse, StreamingHttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.core.middleware.alb_health import (
    ALB_HEALTH_CHECK_USER_AGENT,
    AlbHealthCheckHostMiddleware,
)
from apps.core.middleware.csp_middleware import ContentSecurityPolicyMiddleware


class AlbHealthCheckHostMiddlewareEdgeTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    @override_settings(
        ALLOWED_HOSTS=["api.example.com", "*"],
        ENABLE_LEGACY_API_PREFIX=False,
    )
    def test_alb_probe_is_normalized_to_canonical_https_host(self):
        request = self.factory.get(
            "/health/ready",
            HTTP_HOST="10.0.0.1",
            HTTP_USER_AGENT=ALB_HEALTH_CHECK_USER_AGENT,
        )
        middleware = AlbHealthCheckHostMiddleware(lambda received: received)

        self.assertIs(middleware(request), request)
        self.assertEqual(request.META["HTTP_HOST"], "api.example.com")
        self.assertEqual(request.META["HTTP_X_FORWARDED_PROTO"], "https")

    @override_settings(
        ALLOWED_HOSTS=["*", ".example.com", ""],
        ENABLE_LEGACY_API_PREFIX=False,
    )
    def test_probe_is_left_unchanged_without_a_canonical_allowed_host(self):
        request = self.factory.get(
            "/health",
            HTTP_HOST="10.0.0.1",
            HTTP_USER_AGENT=ALB_HEALTH_CHECK_USER_AGENT,
        )

        AlbHealthCheckHostMiddleware(lambda received: received)(request)

        self.assertEqual(request.META["HTTP_HOST"], "10.0.0.1")
        self.assertNotIn("HTTP_X_FORWARDED_PROTO", request.META)

    @override_settings(ALLOWED_HOSTS=["api.example.com"], ENABLE_LEGACY_API_PREFIX=True)
    def test_legacy_health_prefix_is_supported_only_when_enabled(self):
        request = self.factory.get(
            "/api/health/live",
            HTTP_USER_AGENT=ALB_HEALTH_CHECK_USER_AGENT,
        )

        AlbHealthCheckHostMiddleware(lambda received: received)(request)

        self.assertEqual(request.META["HTTP_HOST"], "api.example.com")


class ContentSecurityPolicyMiddlewareEdgeTests(SimpleTestCase):
    def setUp(self):
        self.middleware = ContentSecurityPolicyMiddleware(lambda _request: HttpResponse())

    def test_invalid_port_is_not_treated_as_an_origin(self):
        self.assertIsNone(self.middleware._url_origin("https://example.com:not-a-port/path"))

    def test_streaming_and_encoded_responses_are_not_rewritten(self):
        streaming = StreamingHttpResponse(iter([b"<style></style>"]), content_type="text/html")
        self.middleware._nonce_vendor_styles(streaming, "nonce")
        self.assertTrue(streaming.streaming)

        encoded = HttpResponse("<style></style>", content_type="text/html")
        encoded["Content-Encoding"] = "gzip"
        original = encoded.content
        self.middleware._nonce_vendor_styles(encoded, "nonce")
        self.assertEqual(encoded.content, original)

    @patch("apps.core.middleware.csp_middleware.logger.exception")
    def test_unknown_response_charset_is_safely_ignored(self, log_exception):
        response = SimpleNamespace(
            streaming=False,
            charset="not-a-real-codec",
            content=b"<style></style>",
            get=lambda name, default="": "text/html" if name == "Content-Type" else default,
        )

        self.middleware._nonce_vendor_styles(response, "nonce")

        log_exception.assert_called_once_with("Unable to nonce CSP inline elements")
