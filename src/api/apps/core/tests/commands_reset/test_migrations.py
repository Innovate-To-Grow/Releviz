import os
from unittest.mock import MagicMock, patch

from django.test import TestCase

from apps.core.management.commands import resetdb_helpers as helpers
from apps.core.tests.commands_reset.fixtures import FakeCommand


class DeleteMigrationFilesTest(TestCase):
    def test_deletes_py_files_and_removes_pycache(self):
        cmd = FakeCommand()
        app_config = MagicMock()
        app_config.path = "/fake/app"
        app_config.label = "fakeapp"

        with (
            patch.object(helpers.apps, "get_app_configs", return_value=[app_config]),
            patch.object(helpers.settings, "BASE_DIR", "/fake"),
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=True
            ),
            patch(
                "apps.core.management.commands.resetdb_helpers.os.listdir",
                return_value=["0001_initial.py", "__init__.py", "__pycache__", "notes.txt"],
            ),
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.isfile", return_value=True
            ),
            patch("apps.core.management.commands.resetdb_helpers.os.remove") as remove,
            patch(
                "apps.core.management.commands.resetdb_helpers._remove_pycache"
            ) as remove_pycache,
        ):
            helpers.delete_migration_files(cmd)

        # Only the real .py migration file (not __init__.py / notes.txt) is removed.
        remove.assert_called_once_with(os.path.join("/fake/app", "migrations", "0001_initial.py"))
        remove_pycache.assert_called_once()
        self.assertIn("Deleted 1 migration file(s).", cmd.stdout.text)

    def test_skips_apps_outside_base_dir(self):
        cmd = FakeCommand()
        outside = MagicMock()
        outside.path = "/somewhere/else"

        with (
            patch.object(helpers.apps, "get_app_configs", return_value=[outside]),
            patch.object(helpers.settings, "BASE_DIR", "/fake"),
            patch("apps.core.management.commands.resetdb_helpers.os.remove") as remove,
        ):
            helpers.delete_migration_files(cmd)

        remove.assert_not_called()
        self.assertIn("Deleted 0 migration file(s).", cmd.stdout.text)

    def test_skips_apps_without_migrations_dir(self):
        cmd = FakeCommand()
        app_config = MagicMock()
        app_config.path = "/fake/app"

        with (
            patch.object(helpers.apps, "get_app_configs", return_value=[app_config]),
            patch.object(helpers.settings, "BASE_DIR", "/fake"),
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=False
            ),
            patch("apps.core.management.commands.resetdb_helpers.os.remove") as remove,
        ):
            helpers.delete_migration_files(cmd)

        remove.assert_not_called()
        self.assertIn("Deleted 0 migration file(s).", cmd.stdout.text)
