import json
import logging

from django.core.management.base import BaseCommand, CommandError
from django.db import DEFAULT_DB_ALIAS, connections, transaction

from apps.core.models import SiteMaintenanceControl
from apps.scheduling.management.maintenance.audit import _counts
from apps.scheduling.management.maintenance.records import purge_locked_records
from apps.scheduling.models import Event

logger = logging.getLogger(__name__)

CONFIRMATION = "PURGE-SCHEDULING-DATA"


class Command(BaseCommand):
    help = (
        "Destructively remove Scheduling data for the active-status cutover. "
        "The command is a dry run unless --execute is supplied."
    )

    def add_arguments(self, parser):
        parser.add_argument("--execute", action="store_true")
        parser.add_argument("--confirm", default="")
        parser.add_argument("--expected-event-count", type=int)
        parser.add_argument("--database", default=DEFAULT_DB_ALIAS)

    def handle(self, *args, **options):
        database = options["database"]
        if database not in connections:
            raise CommandError(f"Unknown database alias: {database}")

        before = _counts(database)
        if not options["execute"]:
            self.stdout.write(json.dumps({"dryRun": True, **before}, sort_keys=True))
            return

        if options["confirm"] != CONFIRMATION:
            raise CommandError(f"Execution requires --confirm {CONFIRMATION}")
        expected_event_count = options["expected_event_count"]
        if expected_event_count is None or expected_event_count < 0:
            raise CommandError("Execution requires a non-negative --expected-event-count")

        connection = connections[database]
        with transaction.atomic(using=database):
            maintenance = (
                SiteMaintenanceControl.objects.using(database)
                .select_for_update()
                .filter(pk=1)
                .first()
            )
            if maintenance is None or not maintenance.is_maintenance:
                raise CommandError(
                    "Maintenance mode must be enabled before purging Scheduling data"
                )

            if connection.vendor == "postgresql":
                table_name = connection.ops.quote_name(Event._meta.db_table)
                with connection.cursor() as cursor:
                    # Bind parameters cannot represent table identifiers. This
                    # is trusted model metadata escaped by the active backend.
                    cursor.execute(  # nosemgrep: python.lang.security.audit.formatted-sql-query.formatted-sql-query,python.sqlalchemy.security.sqlalchemy-execute-raw-query.sqlalchemy-execute-raw-query
                        f"LOCK TABLE {table_name} IN ACCESS EXCLUSIVE MODE"
                    )

            event_ids = list(
                Event.objects.using(database)
                .select_for_update()
                .order_by("pk")
                .values_list("pk", flat=True)
            )
            if len(event_ids) != expected_event_count:
                raise CommandError(
                    f"Event count changed: expected {expected_event_count}, found {len(event_ids)}"
                )

            purge_locked_records(database, event_ids)
        after = _counts(database)
        report = {"dryRun": False, "before": before, "after": after}
        logger.warning("Scheduling data purge completed: %s", report)
        self.stdout.write(self.style.SUCCESS(json.dumps(report, sort_keys=True)))
