"""Durable worker services, monitoring and startup commands."""

from __future__ import annotations

import re

from scripts.ci.infrastructure.terraform import local_assignment_source, resource_source


def production_worker_errors(terraform_source: str) -> list[str]:
    """Require the two database-backed workers to be durable and observable."""

    errors: list[str] = []
    worker_contracts = {
        "result_worker": (
            r'command\s*=\s*\[\s*"python"\s*,\s*"manage\.py"\s*,'
            r'\s*"recompute_event_results"\s*,\s*"--watch"\s*,'
            r'\s*"--poll-interval=1"\s*\]'
        ),
        "email_worker": (
            r'command\s*=\s*\[\s*"python"\s*,\s*"manage\.py"\s*,'
            r'[\s\S]*?"dispatch_email_jobs"\s*,[\s\S]*?"--watch"\s*,'
            r'[\s\S]*?"--limit=1000"\s*,[\s\S]*?"--concurrency=10"\s*,'
            r'[\s\S]*?"--rate-limit=10"\s*,[\s\S]*?"--poll-interval=1"\s*,?\s*\]'
        ),
    }
    for name, command_pattern in worker_contracts.items():
        task = resource_source(terraform_source, "aws_ecs_task_definition", name)
        service = resource_source(terraform_source, "aws_ecs_service", name)
        alarm = resource_source(
            terraform_source, "aws_cloudwatch_metric_alarm", f"{name}_running_tasks"
        )
        if not task:
            errors.append(f"production Terraform omits the {name} task definition")
            continue
        for pattern, description in {
            command_pattern: "reviewed watch command",
            r"stopTimeout\s*=\s*120": "graceful stop timeout",
            r"healthCheck\s*=\s*local\.worker_health_check": "database health check",
            r"execution_role_arn\s*=\s*aws_iam_role\.ecs_execution\.arn": ("execution role"),
            r"task_role_arn\s*=\s*aws_iam_role\.ecs_task\.arn": "application task role",
            r"environment\s*=\s*local\.worker_container_environment": (
                "startup-suppressed worker environment"
            ),
            r"secrets\s*=\s*local\.backend_container_secrets": "backend secret allowlist",
        }.items():
            if not re.search(pattern, task, re.MULTILINE | re.DOTALL):
                errors.append(f"production Terraform {name} omits its {description}")
        if not service:
            errors.append(f"production Terraform omits the {name} ECS service")
        else:
            for pattern, description in {
                r"desired_count\s*=\s*1": "single durable replica",
                r"deployment_circuit_breaker\s*\{[\s\S]*?enable\s*=\s*true[\s\S]*?rollback\s*=\s*true": (
                    "automatic rollback"
                ),
                r"assign_public_ip\s*=\s*false": "private networking",
                r"security_groups\s*=\s*\[aws_security_group\.backend\.id\]": (
                    "backend security group"
                ),
            }.items():
                if not re.search(pattern, service, re.MULTILINE | re.DOTALL):
                    errors.append(f"production Terraform {name} service omits {description}")
        if not alarm or not re.search(
            r'metric_name\s*=\s*"RunningTaskCount"[\s\S]*?'
            r'treat_missing_data\s*=\s*"breaching"',
            alarm,
            re.MULTILINE | re.DOTALL,
        ):
            errors.append(f"production Terraform {name} omits its fail-closed running-task alarm")

    worker_environment = local_assignment_source(terraform_source, "worker_container_environment")
    worker_health_check = local_assignment_source(terraform_source, "worker_health_check")
    worker_startup_environment = {
        "DJANGO_CREATE_DEFAULT_ADMIN": "0",
        "DJANGO_MIGRATE_ON_START": "1",
        "DJANGO_SKIP_STARTUP_TASKS": "1",
    }
    for name, expected_value in worker_startup_environment.items():
        if not re.search(
            rf'\{{\s*name\s*=\s*"{name}"\s*,\s*value\s*=\s*"{expected_value}"\s*\}}',
            worker_environment,
        ):
            errors.append(f"production worker environment omits {name}")
    if not re.search(
        r'"python\s+manage\.py\s+migrate\s+--check\s+--noinput"',
        worker_health_check,
    ):
        errors.append("production worker health check does not reject pending migrations")

    email_outcome_contracts = {
        "permanent_email_failures": (
            None,
            "permanent_failure",
            "PermanentEmailFailures",
        ),
        "uncertain_email_outcomes": (
            "email_delivery_outcome_uncertain",
            "uncertain",
            "UncertainEmailOutcomes",
        ),
    }
    for name, (event, status, metric_name) in email_outcome_contracts.items():
        metric_filter = resource_source(terraform_source, "aws_cloudwatch_log_metric_filter", name)
        alarm = resource_source(terraform_source, "aws_cloudwatch_metric_alarm", name)
        required_filter_patterns = {
            r"log_group_name\s*=\s*aws_cloudwatch_log_group\.email_worker\.name": (
                "email-worker log source"
            ),
            rf"pattern\s*=[^\n]*{re.escape(status)}": "terminal status filter",
            rf'name\s*=\s*"{re.escape(metric_name)}"': "reviewed metric name",
            r'namespace\s*=\s*"Releviz/\$\{var\.environment\}"': ("production metric namespace"),
        }
        if event is not None:
            required_filter_patterns[rf"pattern\s*=[^\n]*{re.escape(event)}"] = (
                "structured event filter"
            )
        for pattern, description in required_filter_patterns.items():
            if not re.search(pattern, metric_filter, re.MULTILINE | re.DOTALL):
                errors.append(f"production Terraform {name} metric filter omits its {description}")
        for pattern, description in {
            rf'metric_name\s*=\s*"{re.escape(metric_name)}"': "reviewed metric",
            r'namespace\s*=\s*"Releviz/\$\{var\.environment\}"': ("production metric namespace"),
            r"threshold\s*=\s*1": "fail-closed threshold",
            r'treat_missing_data\s*=\s*"notBreaching"': "missing-data policy",
            r"alarm_actions\s*=\s*var\.alarm_action_arns": "SNS alarm actions",
        }.items():
            if not re.search(pattern, alarm, re.MULTILINE | re.DOTALL):
                errors.append(f"production Terraform {name} alarm omits its {description}")
    return errors


def production_worker_entrypoint_errors(source: str) -> list[str]:
    """Require worker startup to complete locked migrations without web-only tasks."""

    match = re.search(
        r'if\s+\[\s*"\$\{DJANGO_MIGRATE_ON_START:-0\}"\s*=\s*"1"\s*\]\s*;\s*then'
        r"(?P<migration_only>[\s\S]*?)"
        r'elif\s+\[\s*"\$\{DJANGO_SKIP_STARTUP_TASKS:-0\}"\s*!=\s*"1"\s*\]'
        r"\s*;\s*then",
        source,
    )
    if match is None:
        return ["backend entrypoint omits the worker migration-only startup branch"]

    errors: list[str] = []
    migration_only = match.group("migration_only")
    if not re.search(r"python\s+manage\.py\s+migrate_locked\s+--noinput", migration_only):
        errors.append("backend entrypoint worker startup omits locked migrations")
    if "collectstatic" in migration_only or "ensure_default_admin" in migration_only:
        errors.append("backend entrypoint worker startup runs web-only mutation tasks")
    if not re.search(r'(?m)^exec\s+"\$@"\s*$', source):
        errors.append("backend entrypoint does not exec the worker command after migrations")
    return errors
