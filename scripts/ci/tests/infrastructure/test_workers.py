from pathlib import Path
from unittest import TestCase

from scripts.ci.validate_deployment_contract import (
    production_worker_entrypoint_errors,
    production_worker_errors,
)


class ProductionWorkerTests(TestCase):
    def test_production_workers_monitor_terminal_email_outcomes(self):
        source = (Path(__file__).resolve().parents[4] / "infra/prod/main.tf").read_text(
            encoding="utf-8"
        )
        self.assertEqual(production_worker_errors(source), [])

        self.assertIn(
            (
                "production Terraform permanent_email_failures metric filter omits its "
                "email-worker log source"
            ),
            production_worker_errors(
                source.replace(
                    "log_group_name = aws_cloudwatch_log_group.email_worker.name",
                    "log_group_name = aws_cloudwatch_log_group.backend.name",
                    1,
                )
            ),
        )
        self.assertIn(
            (
                "production Terraform uncertain_email_outcomes metric filter omits its "
                "structured event filter"
            ),
            production_worker_errors(
                source.replace("email_delivery_outcome_uncertain", "other_event", 1)
            ),
        )
        self.assertIn(
            "production worker health check does not reject pending migrations",
            production_worker_errors(
                source.replace(
                    "python manage.py migrate --check --noinput",
                    "python manage.py check",
                    1,
                )
            ),
        )

    def test_worker_entrypoint_runs_only_locked_migrations_before_command(self):
        source = (Path(__file__).resolve().parents[4] / "src/api/docker-entrypoint.sh").read_text(
            encoding="utf-8"
        )
        self.assertEqual(production_worker_entrypoint_errors(source), [])
        self.assertIn(
            "backend entrypoint worker startup omits locked migrations",
            production_worker_entrypoint_errors(
                source.replace(
                    "python manage.py migrate_locked --noinput",
                    "python manage.py check",
                    1,
                )
            ),
        )
        self.assertIn(
            "backend entrypoint worker startup runs web-only mutation tasks",
            production_worker_entrypoint_errors(
                source.replace(
                    "python manage.py migrate_locked --noinput",
                    (
                        "python manage.py migrate_locked --noinput\n"
                        "  python manage.py collectstatic --noinput"
                    ),
                    1,
                )
            ),
        )
