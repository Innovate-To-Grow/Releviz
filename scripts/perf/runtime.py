"""Environment and database checks shared by local scale commands."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}
LOCAL_DATABASE_HOSTS = LOOPBACK_HOSTS | {""}


def configure_django(settings_module: str) -> None:
    sys.path.insert(0, str(REPOSITORY_ROOT / "src" / "api"))
    os.environ["DJANGO_SETTINGS_MODULE"] = settings_module
    import django

    django.setup()


def _database_details():
    from django.db import connection

    connection.ensure_connection()
    details = connection.settings_dict
    host = str(details.get("HOST") or "").strip().lower()
    return connection.vendor, host, str(details.get("NAME") or "")


def _require_performance_name(name):
    if not any(marker in name.lower() for marker in ("test", "perf")):
        raise RuntimeError(f"refusing database {name!r}; its name must contain 'test' or 'perf'")


def assert_safe_database(args: argparse.Namespace) -> dict:
    vendor, host, database_name = _database_details()
    if vendor != "postgresql":
        raise RuntimeError(
            f"refusing database vendor {vendor!r}; this scenario requires PostgreSQL"
        )
    if host not in LOCAL_DATABASE_HOSTS and not args.allow_remote_database:
        raise RuntimeError(
            f"refusing non-loopback PostgreSQL host {host!r}; use --allow-remote-database only "
            "for an explicitly isolated performance database"
        )
    if not args.allow_nonperformance_database_name:
        _require_performance_name(database_name)
    return {
        "vendor": vendor,
        "host": host or "local-socket",
        "name": database_name,
    }


def assert_safe_runtime() -> dict:
    from django.conf import settings

    vendor, host, database_name = _database_details()
    if vendor != "postgresql":
        raise RuntimeError("this benchmark requires PostgreSQL")
    if host not in LOCAL_DATABASE_HOSTS:
        raise RuntimeError(f"refusing non-loopback PostgreSQL host {host!r}")
    _require_performance_name(database_name)
    if getattr(settings, "USE_SES_EMAIL_PROVIDER", False):
        raise RuntimeError("refusing to run while the SES provider is enabled")
    backend = str(getattr(settings, "EMAIL_BACKEND", ""))
    safe_backends = (
        "django.core.mail.backends.locmem.EmailBackend",
        "django.core.mail.backends.filebased.EmailBackend",
        "django.core.mail.backends.console.EmailBackend",
    )
    if backend not in safe_backends:
        raise RuntimeError(f"refusing non-simulator email backend {backend!r}")
    return {
        "database": database_name,
        "host": host or "local-socket",
        "emailBackend": backend,
    }
