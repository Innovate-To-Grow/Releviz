from unittest.mock import MagicMock, patch

from django.test import TestCase

from apps.core.management.commands import resetdb_helpers as helpers
from apps.core.tests.commands_reset.fixtures import FakeCommand, _cursor_mock


class ResetVendorTest(TestCase):
    def test_reset_postgresql_runs_schema_sql_and_grants_user(self):
        connection, cursor = _cursor_mock()
        connection.settings_dict = {"USER": "appuser"}

        fake_sql = MagicMock()
        fake_sql.SQL.return_value.format.return_value = "GRANT SQL"
        with patch.dict("sys.modules", {"psycopg": MagicMock(sql=fake_sql)}):
            helpers.reset_postgresql(connection)

        executed = [c.args[0] for c in cursor.execute.call_args_list]
        self.assertIn("DROP SCHEMA public CASCADE;", executed)
        self.assertIn("CREATE SCHEMA public;", executed)
        self.assertIn("GRANT ALL ON SCHEMA public TO public;", executed)
        self.assertIn("GRANT SQL", executed)

    def test_reset_postgresql_without_user_skips_grant(self):
        connection, cursor = _cursor_mock()
        connection.settings_dict = {"USER": ""}

        helpers.reset_postgresql(connection)

        executed = [c.args[0] for c in cursor.execute.call_args_list]
        self.assertEqual(len(executed), 3)  # no per-user grant

    def test_reset_mysql_drops_each_table(self):
        connection, cursor = _cursor_mock()
        connection.ops.quote_name.side_effect = lambda name: f"`{name.replace('`', '``')}`"
        cursor.fetchall.return_value = [("members",), ("events",)]

        helpers.reset_mysql(connection)

        executed = [c.args[0] for c in cursor.execute.call_args_list]
        self.assertIn("SET FOREIGN_KEY_CHECKS = 0;", executed)
        self.assertIn("DROP TABLE IF EXISTS `members` CASCADE;", executed)
        self.assertIn("DROP TABLE IF EXISTS `events` CASCADE;", executed)
        self.assertIn("SET FOREIGN_KEY_CHECKS = 1;", executed)


class ResetSqliteTest(TestCase):
    def test_memory_database_drops_tables(self):
        cmd = FakeCommand()
        connection = MagicMock()
        connection.settings_dict = {"NAME": ":memory:"}

        with patch("apps.core.management.commands.resetdb_helpers.drop_sqlite_tables") as drop:
            helpers.reset_sqlite(cmd, connection)

        drop.assert_called_once_with(connection)
        self.assertIn("Memory database detected.", cmd.stdout.text)

    def test_existing_file_is_deleted(self):
        cmd = FakeCommand()
        connection = MagicMock()
        connection.settings_dict = {"NAME": "/tmp/dev.sqlite3"}

        with (
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=True
            ),
            patch("apps.core.management.commands.resetdb_helpers.os.remove") as remove,
        ):
            helpers.reset_sqlite(cmd, connection)

        connection.close.assert_called_once()
        remove.assert_called_once_with("/tmp/dev.sqlite3")
        self.assertIn("Deleted SQLite file: /tmp/dev.sqlite3", cmd.stdout.text)

    def test_delete_failure_falls_back_to_drop_tables(self):
        cmd = FakeCommand()
        connection = MagicMock()
        connection.settings_dict = {"NAME": "/tmp/dev.sqlite3"}

        with (
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=True
            ),
            patch(
                "apps.core.management.commands.resetdb_helpers.os.remove",
                side_effect=OSError("locked"),
            ),
            patch("apps.core.management.commands.resetdb_helpers.drop_sqlite_tables") as drop,
        ):
            helpers.reset_sqlite(cmd, connection)

        drop.assert_called_once_with(connection)
        self.assertIn("Could not delete SQLite file: locked", cmd.stdout.text)

    def test_missing_file_writes_message(self):
        cmd = FakeCommand()
        connection = MagicMock()
        connection.settings_dict = {"NAME": "/tmp/missing.sqlite3"}

        with patch(
            "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=False
        ):
            helpers.reset_sqlite(cmd, connection)

        self.assertIn("SQLite file not found at /tmp/missing.sqlite3", cmd.stdout.text)

    def test_drop_sqlite_tables_skips_sequence_table(self):
        connection, cursor = _cursor_mock()
        connection.ops.quote_name.side_effect = lambda name: (
            f'"{name.replace(chr(34), chr(34) * 2)}"'
        )
        cursor.fetchall.return_value = [("members",), ("sqlite_sequence",)]

        helpers.drop_sqlite_tables(connection)

        executed = [c.args[0] for c in cursor.execute.call_args_list]
        self.assertIn("PRAGMA foreign_keys = OFF;", executed)
        self.assertIn('DROP TABLE IF EXISTS "members";', executed)
        self.assertNotIn('DROP TABLE IF EXISTS "sqlite_sequence";', executed)
        self.assertIn("PRAGMA foreign_keys = ON;", executed)
