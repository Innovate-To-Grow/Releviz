"""Production resources and their links to application services."""

from __future__ import annotations

import re
from pathlib import Path

from scripts.ci.infrastructure.administrator import production_default_admin_task_errors
from scripts.ci.infrastructure.headers import production_amplify_custom_headers_errors
from scripts.ci.infrastructure.network import (
    production_alb_security_group_errors,
    production_ecs_task_definition_errors,
    production_proxy_configuration_errors,
)
from scripts.ci.infrastructure.workers import (
    production_worker_entrypoint_errors,
    production_worker_errors,
)
from scripts.ci.release.paths import BACKEND_ENTRYPOINT, ROOT, TERRAFORM_ENVIRONMENTS


def production_infrastructure_errors(root: Path) -> list[str]:
    errors: list[str] = []
    production_terraform = (
        root / TERRAFORM_ENVIRONMENTS["production"].relative_to(ROOT)
    ).read_text(encoding="utf-8")
    production_invariants = {
        r'resource\s+"aws_ecs_service"\s+"backend"': "a backend ECS service",
        r'resource\s+"aws_ecs_service"\s+"result_worker"': ("a durable result-worker ECS service"),
        r'resource\s+"aws_ecs_service"\s+"email_worker"': ("a durable email-worker ECS service"),
        r'resource\s+"aws_ecs_service"\s+"frontend"': "a frontend ECS rollback service",
        r"assign_public_ip\s*=\s*false": "private ECS networking",
        r"multi_az\s*=\s*true": "Multi-AZ PostgreSQL",
        r"manage_master_user_password\s*=\s*true": "an RDS-managed database password",
        r"deployment_circuit_breaker\s*\{": "ECS automatic rollback",
        r"alarm_actions\s*=\s*var\.alarm_action_arns": "monitored alarm actions",
        r'resource\s+"aws_amplify_app"\s+"frontend"': "an Amplify frontend app",
        r'platform\s*=\s*"WEB"': "static Amplify hosting",
        r'resource\s+"aws_amplify_branch"\s+"candidate"': "an Amplify candidate branch",
        r'resource\s+"aws_amplify_branch"\s+"production"': ("an Amplify production branch"),
        r'resource\s+"aws_amplify_domain_association"\s+"frontend"': (
            "an Amplify custom-domain association"
        ),
        r"count\s*=\s*var\.enable_amplify_domain\s*\?\s*1\s*:\s*0": (
            "health-gated Amplify domain cutover"
        ),
        (
            r"removed\s*\{[\s\S]*from\s*=\s*aws_route53_record\.app"
            r"[\s\S]*destroy\s*=\s*false"
        ): "non-destructive legacy apex-record state removal",
        (
            r'\{\s*name\s*=\s*"AUTH_TRUSTED_PROXY_COUNT"\s*,'
            r'\s*value\s*=\s*"1"\s*\}'
        ): "one-hop public ALB proxy trust",
        r'xff_header_processing_mode\s*=\s*"append"': "explicit ALB XFF append mode",
        r"enable_xff_client_port\s*=\s*false": "port-free ALB XFF addresses",
        r"amplify-routes\.json": "a shared Amplify static route manifest",
        r"amplify-custom-headers\.json": "a reviewed Amplify security-header policy",
        r'resource\s+"aws_route53_record"\s+"api"': "an API-domain ALB alias",
        r'resource\s+"aws_lb_listener_certificate"\s+"api"': ("an API-domain ALB certificate"),
        r'resource\s+"aws_lb_listener_rule"\s+"backend_api_host"': (
            "host-wide API-domain backend routing"
        ),
        r"enable_legacy_api_compatibility": ("a bounded first-release compatibility switch"),
        r'\{\s*name\s*=\s*"BACKEND_URL"\s*,\s*value\s*=\s*local\.api_url\s*\}': (
            "the canonical API URL in the backend runtime"
        ),
        r'resource\s+"aws_cloudwatch_metric_alarm"\s+"amplify_5xx"': (
            "Amplify hosting 5xx monitoring"
        ),
        (
            r'command\s*=\s*\[\s*"python"\s*,\s*"manage\.py"\s*,'
            r'\s*"send_due_event_reminders"\s*,\s*"--window-minutes=20"\s*\]'
        ): "a runnable scheduled reminder command",
    }
    for pattern, description in production_invariants.items():
        if not re.search(pattern, production_terraform):
            errors.append(f"production Terraform omits {description}")
    errors.extend(production_alb_security_group_errors(production_terraform))
    errors.extend(production_proxy_configuration_errors(production_terraform))
    errors.extend(production_ecs_task_definition_errors(production_terraform))
    errors.extend(production_worker_errors(production_terraform))
    entrypoint_path = root / BACKEND_ENTRYPOINT.relative_to(ROOT)
    if entrypoint_path.exists():
        errors.extend(
            production_worker_entrypoint_errors(entrypoint_path.read_text(encoding="utf-8"))
        )
    else:
        errors.append("backend entrypoint is missing")
    errors.extend(production_default_admin_task_errors(production_terraform))
    errors.extend(production_amplify_custom_headers_errors(production_terraform))
    return errors
