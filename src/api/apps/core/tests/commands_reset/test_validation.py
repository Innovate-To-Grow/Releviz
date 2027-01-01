from io import StringIO
from unittest.mock import MagicMock, patch

from django.core.exceptions import ValidationError
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, override_settings


class SeedAdminE2EEdgeTests(TestCase):
    def test_all_identity_arguments_are_required(self):
        with self.assertRaisesMessage(CommandError, "are required"):
            call_command(
                "seed_admin_e2e",
                "--yes",
                email=" ",
                password="safe-test-password",
                nonstaff_email="nonstaff@example.com",
                action_email="action@example.com",
            )

    @patch(
        "apps.core.management.fixtures.accounts.validate_password",
        side_effect=[None, ValidationError("weak nonstaff password")],
    )
    def test_nonstaff_password_validation_failure_is_reported(self, _validate):
        with self.assertRaisesMessage(CommandError, "Refusing weak E2E nonstaff password"):
            call_command(
                "seed_admin_e2e",
                "--yes",
                email="admin@example.com",
                password="safe-test-password",
                nonstaff_email="nonstaff@example.com",
                action_email="action@example.com",
            )


class ResetDBEdgeTests(SimpleTestCase):
    @override_settings(DEBUG=True)
    def test_keep_migrations_skips_migration_file_deletion(self):
        connection = MagicMock(vendor="sqlite", settings_dict={"NAME": "test"})
        with (
            patch("apps.core.management.commands.resetdb.connections", {"default": connection}),
            patch("apps.core.management.commands.resetdb.delete_migration_files") as delete,
            patch("apps.core.management.commands.resetdb.reset_sqlite"),
            patch("apps.core.management.commands.resetdb.create_default_admin"),
            patch("apps.core.management.commands.resetdb.call_command"),
        ):
            call_command(
                "resetdb",
                "--force",
                "--confirm=RESET_DB",
                "--keep-migrations",
                stdout=StringIO(),
            )

        delete.assert_not_called()
