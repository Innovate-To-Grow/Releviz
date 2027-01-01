mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

run "task_definitions" {
  command = plan

  variables {
    backend_image_tag                 = "0123456789abcdef0123456789abcdef01234567"
    frontend_image_tag                = "0123456789abcdef0123456789abcdef01234567"
    django_secret_key_arn             = "arn:aws:secretsmanager:us-west-2:123456789012:secret:django"
    django_field_encryption_key_arn   = "arn:aws:secretsmanager:us-west-2:123456789012:secret:field-key"
    metrics_bearer_token_arn          = "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics"
    default_admin_password_secret_arn = "arn:aws:secretsmanager:us-west-2:123456789012:secret:releviz/prod/default-admin-password-Ab12Cd"
    alarm_action_arns                 = ["arn:aws:sns:us-west-2:123456789012:production-alerts"]
    amplify_app_id                    = "dtest"
    custom_domain                     = "production.releviz.com"
    route53_zone_id                   = "Z1234567890"
    enable_amplify_domain             = true
    existing_acm_certificate_arn      = "arn:aws:acm:us-west-2:123456789012:certificate/test"
  }

  assert {
    condition = (
      strcontains(
        one([
          for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
          environment.value if environment.name == "DJANGO_ALLOWED_HOSTS"
        ]),
        "api.releviz.com"
      ) &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
        environment.value if environment.name == "BACKEND_URL"
      ]) == "https://api.releviz.com" &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
        environment.value if environment.name == "ENABLE_LEGACY_API_PREFIX"
      ]) == "0" &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.frontend.container_definitions)[0].environment :
        environment.value if environment.name == "BACKEND_URL"
      ]) == "https://api.releviz.com" &&
      strcontains(
        one([
          for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
          environment.value if environment.name == "CSRF_TRUSTED_ORIGINS"
        ]),
        "https://candidate.dtest.amplifyapp.com"
      )
    )
    error_message = "Django must use the API hostname, disable the legacy prefix, and trust both frontend branch origins during smoke testing."
  }

  assert {
    condition = (
      aws_ecs_task_definition.default_admin.family == "releviz-prod-default-admin-task" &&
      aws_ecs_task_definition.default_admin.execution_role_arn == aws_iam_role.ecs_execution.arn &&
      aws_ecs_task_definition.default_admin.task_role_arn == null &&
      aws_ecs_task_definition.default_admin.requires_compatibilities == toset(["FARGATE"]) &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].name == "releviz-prod-default-admin" &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].image == local.backend_image_uri &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].command == [
        "python",
        "manage.py",
        "ensure_default_admin",
        "--yes",
        "--create-only",
      ] &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].portMappings == [] &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].environment :
        environment.value if environment.name == "DJANGO_SKIP_STARTUP_TASKS"
      ]) == "1" &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].environment :
        environment.value if environment.name == "DJANGO_CREATE_DEFAULT_ADMIN"
      ]) == "0" &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].environment :
        environment.value if environment.name == "DJANGO_SUPERUSER_EMAIL"
      ]) == "admin@releviz.com" &&
      length([
        for environment in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].environment :
        environment if environment.name == "ENABLE_LEGACY_API_PREFIX"
      ]) == 0
    )
    error_message = "The default administrator must run through a dedicated role-free Fargate task definition with the immutable backend image and create-only command."
  }

  assert {
    condition = (
      aws_ecs_task_definition.result_worker.family == "releviz-prod-result-worker-task" &&
      aws_ecs_task_definition.email_worker.family == "releviz-prod-email-worker-task" &&
      aws_ecs_task_definition.result_worker.execution_role_arn == aws_iam_role.ecs_execution.arn &&
      aws_ecs_task_definition.email_worker.execution_role_arn == aws_iam_role.ecs_execution.arn &&
      aws_ecs_task_definition.result_worker.task_role_arn == aws_iam_role.ecs_task.arn &&
      aws_ecs_task_definition.email_worker.task_role_arn == aws_iam_role.ecs_task.arn &&
      jsondecode(aws_ecs_task_definition.result_worker.container_definitions)[0].image == local.backend_image_uri &&
      jsondecode(aws_ecs_task_definition.email_worker.container_definitions)[0].image == local.backend_image_uri &&
      jsondecode(aws_ecs_task_definition.result_worker.container_definitions)[0].command == [
        "python",
        "manage.py",
        "recompute_event_results",
        "--watch",
        "--poll-interval=1",
      ] &&
      jsondecode(aws_ecs_task_definition.email_worker.container_definitions)[0].command == [
        "python",
        "manage.py",
        "dispatch_email_jobs",
        "--watch",
        "--limit=1000",
        "--concurrency=10",
        "--rate-limit=10",
        "--poll-interval=1",
      ]
    )
    error_message = "Both worker task definitions must use the immutable backend image, reviewed roles, and durable watch commands."
  }

  assert {
    condition = alltrue([
      for task in [aws_ecs_task_definition.result_worker, aws_ecs_task_definition.email_worker] :
      jsondecode(task.container_definitions)[0].stopTimeout == 120 &&
      jsondecode(task.container_definitions)[0].healthCheck == local.worker_health_check &&
      jsondecode(task.container_definitions)[0].portMappings == [] &&
      one([
        for environment in jsondecode(task.container_definitions)[0].environment :
        environment.value if environment.name == "DJANGO_SKIP_STARTUP_TASKS"
      ]) == "1" &&
      one([
        for environment in jsondecode(task.container_definitions)[0].environment :
        environment.value if environment.name == "DJANGO_MIGRATE_ON_START"
      ]) == "1" &&
      one([
        for environment in jsondecode(task.container_definitions)[0].environment :
        environment.value if environment.name == "DJANGO_CREATE_DEFAULT_ADMIN"
      ]) == "0" &&
      toset([
        for secret in jsondecode(task.container_definitions)[0].secrets : secret.name
        ]) == toset([
        "DJANGO_SECRET_KEY",
        "DJANGO_FIELD_ENCRYPTION_KEY",
        "METRICS_BEARER_TOKEN",
        "DB_PASSWORD",
      ])
    ])
    error_message = "Workers must run locked migrations before skipping web startup mutations, receive only backend secrets, expose no ports, drain gracefully, and report database health."
  }

  assert {
    condition = (
      length(jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].secrets) == 5 &&
      length(distinct([
        for secret in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].secrets :
        secret.name
      ])) == 5 &&
      toset([
        for secret in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].secrets :
        secret.name
        ]) == toset([
        "DJANGO_SECRET_KEY",
        "DJANGO_FIELD_ENCRYPTION_KEY",
        "METRICS_BEARER_TOKEN",
        "DB_PASSWORD",
        "DJANGO_SUPERUSER_PASSWORD",
      ]) &&
      one([
        for secret in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].secrets :
        secret.valueFrom if secret.name == "DJANGO_SUPERUSER_PASSWORD"
      ]) == "${var.default_admin_password_secret_arn}:password::" &&
      length([
        for secret in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].secrets :
        secret if secret.name == "DJANGO_SUPERUSER_PASSWORD"
      ]) == 0 &&
      length([
        for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
        environment if environment.name == "DJANGO_SUPERUSER_EMAIL"
      ]) == 0 &&
      anytrue([
        for statement in jsondecode(aws_iam_role_policy.ecs_execution_secrets.policy).Statement :
        contains(statement.Action, "secretsmanager:GetSecretValue") &&
        contains(statement.Resource, var.default_admin_password_secret_arn)
      ])
    )
    error_message = "Only the one-off task may receive the administrator password and email, while the execution role must be able to retrieve that exact secret."
  }
}
