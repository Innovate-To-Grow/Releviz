from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from apps.core.tests.config.environment import PROD_ENV, reload_prod_settings


class ProxyValidationTests(SimpleTestCase):
    def test_allowed_hosts_must_contain_a_host(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "DJANGO_ALLOWED_HOSTS": " , "},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "DJANGO_ALLOWED_HOSTS must include at least one host.",
            ):
                reload_prod_settings()

    def test_proxy_cidr_hops_must_be_an_integer(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "AUTH_TRUSTED_PROXY_CIDR_HOPS": "invalid"},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "AUTH_TRUSTED_PROXY_CIDR_HOPS must be a non-negative integer.",
            ):
                reload_prod_settings()

    def test_proxy_cidr_hops_must_be_nonnegative(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "AUTH_TRUSTED_PROXY_CIDR_HOPS": "-1"},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "AUTH_TRUSTED_PROXY_CIDR_HOPS must be a non-negative integer.",
            ):
                reload_prod_settings()

    def test_proxy_cidr_hops_require_cidrs(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "AUTH_TRUSTED_PROXY_CIDR_HOPS": "1"},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "AUTH_TRUSTED_PROXY_CIDRS is required when AUTH_TRUSTED_PROXY_CIDR_HOPS is set.",
            ):
                reload_prod_settings()

    def test_multiple_trusted_proxies_require_cidrs(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "AUTH_TRUSTED_PROXY_COUNT": "2"},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "AUTH_TRUSTED_PROXY_CIDRS is required when AUTH_TRUSTED_PROXY_COUNT exceeds one.",
            ):
                reload_prod_settings()

    def test_proxy_cidrs_must_be_valid_networks(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "AUTH_TRUSTED_PROXY_CIDRS": "not-a-network"},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "AUTH_TRUSTED_PROXY_CIDRS must contain valid IPv4 or IPv6 networks.",
            ):
                reload_prod_settings()

    def test_valid_proxy_network_configuration_is_preserved(self):
        with patch.dict(
            "os.environ",
            {
                **PROD_ENV,
                "AUTH_TRUSTED_PROXY_COUNT": "2",
                "AUTH_TRUSTED_PROXY_CIDR_HOPS": "1",
                "AUTH_TRUSTED_PROXY_CIDRS": "10.0.0.0/8,2001:db8::/32",
            },
            clear=True,
        ):
            settings = reload_prod_settings()

        self.assertEqual(settings.AUTH_TRUSTED_PROXY_COUNT, 2)
        self.assertEqual(settings.AUTH_TRUSTED_PROXY_CIDR_HOPS, 1)
        self.assertEqual(settings.AUTH_TRUSTED_PROXY_CIDRS, ["10.0.0.0/8", "2001:db8::/32"])
