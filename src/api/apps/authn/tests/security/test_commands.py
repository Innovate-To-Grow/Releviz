from __future__ import annotations

import argparse
from unittest.mock import MagicMock, patch

from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase


class EnsureDefaultAdminBranchTests(TestCase):
    def test_missing_email_and_blank_password_env_name_are_rejected(self):
        from apps.authn.management.commands.ensure_default_admin import Command

        command = Command()
        with self.assertRaisesMessage(CommandError, "email"):
            command.handle(
                yes=True,
                email="",
                password_env="PASSWORD",
                first_name="First",
                last_name="Last",
            )
        with self.assertRaisesMessage(CommandError, "password-env"):
            command.handle(
                yes=True,
                email="admin@example.com",
                password_env=" ",
                first_name="First",
                last_name="Last",
            )

    def test_concurrent_claim_without_valid_owner_is_rejected(self):
        from apps.authn.management.commands.ensure_default_admin import (
            Command,
            _ConcurrentAdminCreated,
        )

        command = Command()
        with (
            patch.object(command, "_create_member", side_effect=_ConcurrentAdminCreated),
            patch.object(command, "_find_contact_for_update", return_value=None),
            patch.dict("os.environ", {"PASSWORD": "StrongPass123!"}),
            self.assertRaisesMessage(CommandError, "claimed concurrently"),
        ):
            command.handle(
                yes=True,
                email="race@example.com",
                password_env="PASSWORD",
                first_name="First",
                last_name="Last",
            )


class MigrateLockedBranchTests(SimpleTestCase):
    def test_add_arguments_registers_lock_timeout(self):
        from apps.authn.management.commands.migrate_locked import Command

        parser = argparse.ArgumentParser()
        Command().add_arguments(parser)
        options = parser.parse_args(["--lock-timeout-seconds", "7"])
        self.assertEqual(options.lock_timeout_seconds, 7)

    def test_negative_timeout_is_rejected(self):
        from apps.authn.management.commands.migrate_locked import Command

        with self.assertRaisesMessage(CommandError, "non-negative"):
            Command().handle(database="default", lock_timeout_seconds=-1)

    def test_waits_then_acquires_and_warns_if_release_is_false(self):
        from django.core.management.commands.migrate import Command as MigrateCommand

        from apps.authn.management.commands import migrate_locked
        from apps.authn.tests.commands.test_migrate_locked import _Connection

        connection = _Connection(acquire_results=(False, True), release_result=False)
        command = migrate_locked.Command()
        command.stderr = MagicMock()
        with (
            patch.object(migrate_locked, "connections", {"default": connection}),
            patch.object(migrate_locked.time, "monotonic", side_effect=[0, 0, 0]),
            patch.object(migrate_locked.time, "sleep") as sleep,
            patch.object(MigrateCommand, "handle", return_value="done"),
        ):
            self.assertEqual(command.handle(database="default", lock_timeout_seconds=10), "done")
        sleep.assert_called_once()
        command.stderr.write.assert_called_once()

    def test_lost_connection_needs_no_explicit_unlock(self):
        from django.core.management.commands.migrate import Command as MigrateCommand

        from apps.authn.management.commands import migrate_locked
        from apps.authn.tests.commands.test_migrate_locked import _Connection

        connection = _Connection()
        connection.connection = None
        command = migrate_locked.Command()
        with (
            patch.object(migrate_locked, "connections", {"default": connection}),
            patch.object(MigrateCommand, "handle", return_value="done"),
        ):
            self.assertEqual(command.handle(database="default", lock_timeout_seconds=0), "done")
        self.assertEqual(len(connection.calls), 1)
