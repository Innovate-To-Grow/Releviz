from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from apps.core.tests.config.environment import PROD_ENV, reload_prod_settings


class ProductionTests(SimpleTestCase):
    def test_valid_environment_builds_current_database_storage_and_security_settings(self):
        with patch.dict("os.environ", PROD_ENV, clear=True):
            settings = reload_prod_settings()

        self.assertEqual(
            settings.DATABASES["default"],
            {
                "ENGINE": "django.db.backends.postgresql",
                "NAME": "releviz_prod",
                "USER": "releviz_user",
                "PASSWORD": "releviz_password",
                "HOST": "db.example.com",
                "PORT": "5432",
                "CONN_MAX_AGE": 0,
                "CONN_HEALTH_CHECKS": True,
                "OPTIONS": {
                    "sslmode": "require",
                    "pool": {"min_size": 1, "max_size": 12, "timeout": 30},
                },
            },
        )
        self.assertEqual(
            settings.STORAGES["staticfiles"]["BACKEND"],
            "whitenoise.storage.CompressedManifestStaticFilesStorage",
        )
        self.assertTrue(settings.SECURE_SSL_REDIRECT)
        self.assertTrue(settings.SESSION_COOKIE_SECURE)
        self.assertEqual(settings.AUTH_REFRESH_COOKIE_SAMESITE, "None")

    def test_connection_pool_sizes_follow_the_environment(self):
        env = {
            **PROD_ENV,
            "DB_POOL_MIN_SIZE": "2",
            "DB_POOL_MAX_SIZE": "20",
            "DB_POOL_TIMEOUT": "5",
        }
        with patch.dict("os.environ", env, clear=True):
            settings = reload_prod_settings()

        self.assertEqual(
            settings.DATABASES["default"]["OPTIONS"]["pool"],
            {"min_size": 2, "max_size": 20, "timeout": 5},
        )

    def test_live_stream_is_enabled_unless_the_kill_switch_is_set(self):
        with patch.dict("os.environ", PROD_ENV, clear=True):
            self.assertTrue(reload_prod_settings().LIVE_STREAM_ENABLED)

        with patch.dict("os.environ", {**PROD_ENV, "LIVE_STREAM_ENABLED": "0"}, clear=True):
            self.assertFalse(reload_prod_settings().LIVE_STREAM_ENABLED)

    def test_current_environment_overrides_are_parsed(self):
        env = {
            **PROD_ENV,
            "DJANGO_ALLOWED_HOSTS": "api.example.com, internal.example.com ",
            "CORS_ALLOWED_ORIGINS": "https://one.example, https://two.example",
            "CSRF_TRUSTED_ORIGINS": "https://one.example",
            "DB_ENGINE": "django.db.backends.sqlite3",
            "DB_PORT": "6432",
            "DB_CONN_MAX_AGE": "10",
            "DB_SSLMODE": "verify-full",
            "ENABLE_LEGACY_API_PREFIX": "1",
            "REQUIRE_ENCRYPTED_PASSWORDS": "0",
            "USE_SES_EMAIL_PROVIDER": "0",
            "DJANGO_SECURE_SSL_REDIRECT": "0",
            "EMAIL_BACKEND": "django.core.mail.backends.locmem.EmailBackend",
            "DEFAULT_FROM_EMAIL": "sender@example.com",
        }
        with patch.dict("os.environ", env, clear=True):
            settings = reload_prod_settings()

        self.assertEqual(settings.ALLOWED_HOSTS, ["api.example.com", "internal.example.com"])
        self.assertEqual(
            settings.CORS_ALLOWED_ORIGINS,
            ["https://one.example", "https://two.example"],
        )
        self.assertEqual(settings.CSRF_TRUSTED_ORIGINS, ["https://one.example"])
        self.assertEqual(settings.DATABASES["default"]["ENGINE"], "django.db.backends.sqlite3")
        self.assertEqual(settings.DATABASES["default"]["PORT"], "6432")
        # Django refuses to pool persistent connections, so the old override
        # no longer applies.
        self.assertEqual(settings.DATABASES["default"]["CONN_MAX_AGE"], 0)
        self.assertEqual(settings.DATABASES["default"]["OPTIONS"]["sslmode"], "verify-full")
        self.assertTrue(settings.ENABLE_LEGACY_API_PREFIX)
        self.assertFalse(settings.REQUIRE_ENCRYPTED_PASSWORDS)
        self.assertFalse(settings.USE_SES_EMAIL_PROVIDER)
        self.assertFalse(settings.SECURE_SSL_REDIRECT)
        self.assertEqual(settings.DEFAULT_FROM_EMAIL, "sender@example.com")

    def test_terminal_email_mode_is_rejected(self):
        with patch.dict(
            "os.environ",
            {**PROD_ENV, "PRINT_EMAILS_TO_TERMINAL": "1"},
            clear=True,
        ):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "PRINT_EMAILS_TO_TERMINAL cannot be enabled in production.",
            ):
                reload_prod_settings()

    def test_required_secret_key_is_rejected_when_missing(self):
        env = {key: value for key, value in PROD_ENV.items() if key != "DJANGO_SECRET_KEY"}
        with patch.dict("os.environ", env, clear=True):
            with self.assertRaisesMessage(
                ImproperlyConfigured,
                "DJANGO_SECRET_KEY must be set in production.",
            ):
                reload_prod_settings()
