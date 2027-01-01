from unittest import TestCase

from scripts.ci.validate_deployment_contract import (
    production_default_admin_task_errors,
)


class AdministratorTaskTests(TestCase):
    def test_default_admin_task_is_dedicated_and_create_only(self):
        source = """
locals {
  application_secret_arns = compact([
    var.default_admin_password_secret_arn,
  ])
  default_admin_container_environment = [
    { name = "DJANGO_SKIP_STARTUP_TASKS", value = "1" },
    { name = "DJANGO_CREATE_DEFAULT_ADMIN", value = "0" },
    { name = "DJANGO_SUPERUSER_EMAIL", value = var.default_admin_email },
  ]
  default_admin_container_secrets = [
    {
      name      = "DJANGO_SUPERUSER_PASSWORD"
      valueFrom = "${var.default_admin_password_secret_arn}:password::"
    },
  ]
}
resource "aws_ecs_task_definition" "backend" {
  container_definitions = jsonencode([{
    environment = [
      { name = "DJANGO_CREATE_DEFAULT_ADMIN", value = "0" },
    ]
  }])
}
resource "aws_ecs_task_definition" "default_admin" {
  family = "${local.prefix}-default-admin-task"
  image = local.backend_image_uri
  command = ["python", "manage.py", "ensure_default_admin", "--yes", "--create-only"]
  environment = local.default_admin_container_environment
  secrets = local.default_admin_container_secrets
}
resource "aws_ecs_task_definition" "frontend" {}
"""
        self.assertEqual(production_default_admin_task_errors(source), [])

        mutations = {
            '"--create-only"': "production Terraform omits the create-only default-admin command",
            '"DJANGO_SKIP_STARTUP_TASKS"': (
                "production Terraform omits startup-task suppression in the default-admin task"
            ),
            '"DJANGO_SUPERUSER_PASSWORD"': (
                "production Terraform omits Secrets Manager password injection in the "
                "dedicated task"
            ),
            "environment = local.default_admin_container_environment": (
                "production Terraform omits the dedicated default-admin environment reference"
            ),
            "secrets = local.default_admin_container_secrets": (
                "production Terraform omits the dedicated default-admin secrets reference"
            ),
            "image = local.backend_image_uri": (
                "production Terraform omits the immutable backend image in the dedicated "
                "default-admin task"
            ),
            "var.default_admin_password_secret_arn,\n  ])": (
                "the ECS execution role secret allowlist omits the default-admin password ARN"
            ),
        }
        for needle, expected_error in mutations.items():
            with self.subTest(needle=needle):
                self.assertIn(
                    expected_error,
                    production_default_admin_task_errors(source.replace(needle, "missing", 1)),
                )
