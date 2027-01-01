from __future__ import annotations

from types import SimpleNamespace

from django.test import RequestFactory, SimpleTestCase, override_settings


class SecurityHelperBranchTests(SimpleTestCase):
    def test_normalization_hashing_decision_and_unconfigured_rate_limit(self):
        from apps.authn.security.limits import (
            AuthRateThrottle,
            RateLimitDecision,
            consume_request_rate_limit,
        )
        from apps.authn.security.request_context import (
            normalize_security_identity,
            security_log_key,
        )

        self.assertEqual(normalize_security_identity(" User@Example.COM "), "user@example.com")
        self.assertEqual(len(security_log_key("user@example.com")), 16)
        decision = RateLimitDecision(allowed=False, retry_after=12)
        self.assertFalse(decision.allowed)
        self.assertEqual(decision.retry_after, 12)
        request = SimpleNamespace(META={"REMOTE_ADDR": "198.51.100.10"})
        self.assertTrue(
            consume_request_rate_limit("unconfigured", request, identity="user@example.com").allowed
        )
        self.assertTrue(consume_request_rate_limit("unconfigured", request).allowed)
        self.assertTrue(AuthRateThrottle().allow_request(object(), object()))

    @override_settings(
        AUTH_TRUSTED_PROXY_COUNT=0,
        AUTH_TRUSTED_PROXY_CIDR_HOPS=0,
        AUTH_TRUSTED_PROXY_CIDRS=[],
    )
    def test_client_ip_falls_back_to_remote_address(self):
        from apps.authn.security.request_context import client_ip

        request = SimpleNamespace(META={"REMOTE_ADDR": "198.51.100.9"})
        self.assertEqual(client_ip(request), "198.51.100.9")

    @override_settings(
        FRONTEND_URL="https://frontend.example.com",
        BACKEND_URL="",
        CSRF_TRUSTED_ORIGINS=[],
    )
    def test_cookie_origin_accepts_configured_origin_and_rejects_other_origin(self):
        from rest_framework.exceptions import PermissionDenied as DrfPermissionDenied

        from apps.authn.security.request_context import enforce_cookie_request_origin

        allowed = RequestFactory().post("/", HTTP_ORIGIN="https://frontend.example.com")
        enforce_cookie_request_origin(allowed)
        absent = RequestFactory().post("/")
        enforce_cookie_request_origin(absent)
        rejected = RequestFactory().post("/", HTTP_ORIGIN="https://evil.example.com")
        with self.assertRaises(DrfPermissionDenied):
            enforce_cookie_request_origin(rejected)

    @override_settings(
        AUTH_TRUSTED_PROXY_COUNT=0,
        AUTH_TRUSTED_PROXY_CIDR_HOPS=2,
        AUTH_TRUSTED_PROXY_CIDRS="not-a-cidr, 10.0.0.0/8",
    )
    def test_client_ip_walks_trusted_cidr_chain_and_handles_invalid_hops(self):
        from apps.authn.security.request_context import client_ip

        trusted = SimpleNamespace(
            META={
                "HTTP_X_FORWARDED_FOR": "203.0.113.8, 10.1.1.1, 10.2.2.2",
                "REMOTE_ADDR": "127.0.0.1",
            }
        )
        self.assertEqual(client_ip(trusted), "203.0.113.8")

        invalid = SimpleNamespace(
            META={
                "HTTP_X_FORWARDED_FOR": "203.0.113.8, invalid",
                "REMOTE_ADDR": "127.0.0.1",
            }
        )
        self.assertEqual(client_ip(invalid), "unknown")

        untrusted = SimpleNamespace(
            META={
                "HTTP_X_FORWARDED_FOR": "203.0.113.8, 192.0.2.1",
                "REMOTE_ADDR": "127.0.0.1",
            }
        )
        self.assertEqual(client_ip(untrusted), "192.0.2.1")

    @override_settings(AUTH_TRUSTED_PROXY_COUNT=2, AUTH_TRUSTED_PROXY_CIDR_HOPS=0)
    def test_client_ip_uses_proxy_count_and_rejects_malformed_candidate(self):
        from apps.authn.security.request_context import client_ip

        request = SimpleNamespace(
            META={"HTTP_X_FORWARDED_FOR": "bad, 10.0.0.1", "REMOTE_ADDR": "127.0.0.1"}
        )
        self.assertEqual(client_ip(request), "unknown")

    def test_rate_throttle_wait_returns_retry_after(self):
        from apps.authn.security.limits import AuthRateThrottle

        throttle = AuthRateThrottle()
        throttle.retry_after = 9
        self.assertEqual(throttle.wait(), 9)
