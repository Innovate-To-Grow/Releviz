"""Tests for resetdb_helpers — exercised without mutating the real DB/filesystem."""

from unittest.mock import MagicMock


class FakeStyle:
    """Mimics the Django management style object — returns text unchanged."""

    def NOTICE(self, text):
        return text

    def SUCCESS(self, text):
        return text

    def WARNING(self, text):
        return text


class FakeStdout:
    def __init__(self):
        self.lines = []

    def write(self, text):
        self.lines.append(text)

    @property
    def text(self):
        return "\n".join(self.lines)


class FakeCommand:
    """Stand-in for a management Command used by the helper functions."""

    def __init__(self):
        self.stdout = FakeStdout()
        self.style = FakeStyle()
        self.DEV_ADD_ADMIN_USER = True
        self.DEV_DEFAULT_ADMIN_EMAIL = "dev-admin@example.com"
        self.DEV_DEFAULT_ADMIN_PASSWORD = "supersecret"


def _cursor_mock():
    """Build a connection mock whose cursor works as a context manager."""
    cursor = MagicMock()
    connection = MagicMock()
    connection.cursor.return_value.__enter__.return_value = cursor
    connection.cursor.return_value.__exit__.return_value = False
    return connection, cursor
