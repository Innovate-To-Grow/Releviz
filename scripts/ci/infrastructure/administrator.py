"""Dedicated one-off administrator task configuration."""

from __future__ import annotations

import re

from scripts.ci.infrastructure.terraform import local_assignment_source, resource_source


def production_default_admin_task_errors(terraform_source: str) -> list[str]:
    """Keep administrator credentials confined to a create-only one-off task."""

    errors: list[str] = []
    backend = resource_source(terraform_source, "aws_ecs_task_definition", "backend")
    default_admin = resource_source(terraform_source, "aws_ecs_task_definition", "default_admin")
    default_admin_environment = local_assignment_source(
        terraform_source, "default_admin_container_environment"
    )
    default_admin_secrets = local_assignment_source(
        terraform_source, "default_admin_container_secrets"
    )
    if not default_admin:
        return ["production Terraform omits the dedicated default-admin task definition"]

    required_resource = {
        r'family\s*=\s*"\$\{local\.prefix\}-default-admin-task"': (
            "the dedicated default-admin task family"
        ),
        (
            r'command\s*=\s*\[\s*"python"\s*,\s*"manage\.py"\s*,'
            r'\s*"ensure_default_admin"\s*,\s*"--yes"\s*,\s*"--create-only"\s*\]'
        ): "the create-only default-admin command",
        (
            r"environment\s*=\s*local\.default_admin_container_environment"
        ): "the dedicated default-admin environment reference",
        (
            r"secrets\s*=\s*local\.default_admin_container_secrets"
        ): "the dedicated default-admin secrets reference",
        r"image\s*=\s*local\.backend_image_uri": (
            "the immutable backend image in the dedicated default-admin task"
        ),
    }
    for pattern, description in required_resource.items():
        if not re.search(pattern, default_admin, re.MULTILINE | re.DOTALL):
            errors.append(f"production Terraform omits {description}")

    required_environment = {
        (
            r'\{\s*name\s*=\s*"DJANGO_SKIP_STARTUP_TASKS"\s*,'
            r'\s*value\s*=\s*"1"\s*\}'
        ): "startup-task suppression in the default-admin task",
        (
            r'\{\s*name\s*=\s*"DJANGO_CREATE_DEFAULT_ADMIN"\s*,'
            r'\s*value\s*=\s*"0"\s*\}'
        ): "container-start admin-bootstrap suppression",
        (
            r'\{\s*name\s*=\s*"DJANGO_SUPERUSER_EMAIL"\s*,'
            r"\s*value\s*=\s*var\.default_admin_email\s*\}"
        ): "the reviewed default-admin email",
    }
    for pattern, description in required_environment.items():
        if not re.search(
            pattern,
            default_admin_environment,
            re.MULTILINE | re.DOTALL,
        ):
            errors.append(f"production Terraform omits {description}")

    required_secrets = {
        (
            r'\{\s*name\s*=\s*"DJANGO_SUPERUSER_PASSWORD"\s*,?'
            r'\s*valueFrom\s*=\s*"\$\{var\.default_admin_password_secret_arn\}'
            r':password::"\s*\}'
        ): "Secrets Manager password injection in the dedicated task",
    }
    for pattern, description in required_secrets.items():
        if not re.search(
            pattern,
            default_admin_secrets,
            re.MULTILINE | re.DOTALL,
        ):
            errors.append(f"production Terraform omits {description}")

    if re.search(r"(?m)^[ \t]*task_role_arn\s*=", default_admin):
        errors.append("the default-admin task must not receive an application task role")
    if "ENABLE_LEGACY_API_PREFIX" in (
        default_admin + default_admin_environment + default_admin_secrets
    ):
        errors.append("the default-admin task must not vary with legacy API compatibility")
    if "DJANGO_SUPERUSER_PASSWORD" in backend:
        errors.append("the long-running backend task must not receive the default-admin password")
    if "DJANGO_SUPERUSER_EMAIL" in backend:
        errors.append(
            "the long-running backend task must not receive default-admin bootstrap inputs"
        )
    application_secret_arns = local_assignment_source(terraform_source, "application_secret_arns")
    if not re.search(
        r"application_secret_arns\s*=\s*compact\(\[[\s\S]{0,300}"
        r"var\.default_admin_password_secret_arn",
        application_secret_arns,
    ):
        errors.append(
            "the ECS execution role secret allowlist omits the default-admin password ARN"
        )
    return errors
