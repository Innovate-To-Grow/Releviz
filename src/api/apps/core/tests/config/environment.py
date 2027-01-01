"""Production settings tests for the current API deployment contract."""

import importlib

PROD_ENV = {
    "DJANGO_SECRET_KEY": "test-secret-key",
    "DJANGO_ALLOWED_HOSTS": "api.example.com",
    "FRONTEND_URL": "https://app.example.com",
    "BACKEND_URL": "https://api.example.com",
    "DJANGO_FIELD_ENCRYPTION_KEY": "test-field-key",
    "METRICS_BEARER_TOKEN": "test-metrics-token",
    "DB_NAME": "releviz_prod",
    "DB_USER": "releviz_user",
    "DB_PASSWORD": "releviz_password",
    "DB_HOST": "db.example.com",
}


def reload_prod_settings():
    import config.settings.production as prod_settings

    return importlib.reload(prod_settings)
