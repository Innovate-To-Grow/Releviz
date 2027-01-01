import io
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connections

from apps.authn.models import Member
from apps.core.models import SiteMaintenanceControl
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.management.commands import purge_scheduling_data
from apps.scheduling.models import Event
from apps.scheduling.tests.commands.purge_fixtures import PurgeSchedulingDataCommandCase


class PurgeValidationTests(PurgeSchedulingDataCommandCase):
    def test_default_is_a_non_mutating_dry_run(self):
        output = io.StringIO()
        call_command("purge_scheduling_data", stdout=output)
        self.assertIn('"dryRun": true', output.getvalue())
        self.assertTrue(Event.objects.filter(pk=self.event.pk).exists())
        self.assertTrue(Member.objects.filter(pk=self.temp_member.pk).exists())
        self.assertFalse(SiteMaintenanceControl.objects.exists())

    def test_execution_requires_confirmation_maintenance_and_matching_event_count(self):
        with self.assertRaisesMessage(CommandError, "--confirm PURGE-SCHEDULING-DATA"):
            call_command(
                "purge_scheduling_data",
                execute=True,
                expected_event_count=1,
            )
        with self.assertRaisesMessage(CommandError, "Maintenance mode"):
            call_command(
                "purge_scheduling_data",
                execute=True,
                confirm="PURGE-SCHEDULING-DATA",
                expected_event_count=1,
            )
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        with self.assertRaisesMessage(CommandError, "expected 2, found 1"):
            self.execute(expected=2)
        self.assertTrue(Event.objects.filter(pk=self.event.pk).exists())

    def test_execution_rejects_unknown_database_and_invalid_expected_counts(self):
        with self.assertRaisesMessage(CommandError, "Unknown database alias"):
            call_command("purge_scheduling_data", database="missing")

        for expected in (None, -1):
            with (
                self.subTest(expected=expected),
                self.assertRaisesMessage(CommandError, "non-negative --expected-event-count"),
            ):
                call_command(
                    "purge_scheduling_data",
                    execute=True,
                    confirm="PURGE-SCHEDULING-DATA",
                    expected_event_count=expected,
                )

    def test_postgresql_execution_takes_an_exclusive_event_table_lock(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        real_connection = connections["default"]
        lock_cursor = MagicMock()
        lock_cursor.__enter__.return_value = lock_cursor
        postgres_connection = SimpleNamespace(
            vendor="postgresql",
            ops=real_connection.ops,
            cursor=MagicMock(return_value=lock_cursor),
        )

        with (
            patch.object(
                purge_scheduling_data,
                "connections",
                {"default": postgres_connection},
            ),
            self.assertRaisesMessage(CommandError, "expected 2, found 1"),
        ):
            self.execute(expected=2)

        lock_cursor.execute.assert_called_once_with(
            'LOCK TABLE "scheduling_event" IN ACCESS EXCLUSIVE MODE'
        )

    def test_execution_refuses_a_targeted_processing_email_job(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        self.job.status = EmailDeliveryJob.Status.PROCESSING
        self.job.save(update_fields=["status", "updated_at"])
        with self.assertRaisesMessage(CommandError, "delivery job is processing"):
            self.execute()
        self.assertTrue(Event.objects.filter(pk=self.event.pk).exists())

    def test_execution_refuses_a_privileged_temporary_member(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        self.temp_member.is_staff = True
        self.temp_member.save(update_fields=["is_staff", "updated_at"])
        with self.assertRaisesMessage(CommandError, "staff or superuser"):
            self.execute()
        self.assertTrue(Event.objects.filter(pk=self.event.pk).exists())
        self.assertTrue(Member.objects.filter(pk=self.temp_member.pk).exists())
