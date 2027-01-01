mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

run "services" {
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
      aws_lb_target_group.backend.health_check[0].path == "/health" &&
      aws_lb_target_group.frontend.health_check[0].path == "/"
    )
    error_message = "Production must health-check the database-aware backend endpoint and the frontend root."
  }

  assert {
    condition = (
      aws_db_instance.app.storage_encrypted &&
      aws_db_instance.app.kms_key_id == data.aws_kms_alias.rds.target_key_arn &&
      aws_db_instance.app.multi_az &&
      !aws_db_instance.app.publicly_accessible &&
      aws_db_instance.app.manage_master_user_password &&
      aws_db_instance.app.master_user_secret_kms_key_id == data.aws_kms_alias.secretsmanager.target_key_arn &&
      aws_db_instance.app.deletion_protection &&
      !aws_db_instance.app.skip_final_snapshot &&
      !aws_db_instance.app.delete_automated_backups &&
      aws_db_instance.app.instance_class == "db.t4g.medium" &&
      aws_db_instance.app.backup_retention_period == 30 &&
      aws_db_instance.app.copy_tags_to_snapshot
    )
    error_message = "Production PostgreSQL must use the db.t4g.medium baseline, be private, Multi-AZ, encrypted, deletion-protected, and retain automated and final backups."
  }

  assert {
    condition = alltrue([
      for service in [aws_ecs_service.backend, aws_ecs_service.frontend] :
      service.desired_count >= 2 &&
      service.deployment_minimum_healthy_percent == 100 &&
      service.deployment_maximum_percent == 200 &&
      service.deployment_circuit_breaker[0].enable &&
      service.deployment_circuit_breaker[0].rollback &&
      !service.network_configuration[0].assign_public_ip
    ])
    error_message = "Both production services must run redundantly in private subnets and automatically roll back failed revisions."
  }

  assert {
    condition = alltrue([
      for service in [aws_ecs_service.result_worker, aws_ecs_service.email_worker] :
      service.desired_count == 1 &&
      service.deployment_minimum_healthy_percent == 100 &&
      service.deployment_maximum_percent == 200 &&
      service.deployment_circuit_breaker[0].enable &&
      service.deployment_circuit_breaker[0].rollback &&
      !service.network_configuration[0].assign_public_ip
    ])
    error_message = "Both durable workers must run as private, self-healing single-task ECS services."
  }

  assert {
    condition = (
      aws_appautoscaling_target.backend.min_capacity >= 2 &&
      aws_appautoscaling_target.frontend.min_capacity >= 2 &&
      aws_appautoscaling_target.backend.max_capacity > aws_appautoscaling_target.backend.min_capacity &&
      aws_appautoscaling_target.frontend.max_capacity > aws_appautoscaling_target.frontend.min_capacity
    )
    error_message = "Both production services must have bounded horizontal autoscaling above their redundant baseline."
  }

  assert {
    condition = (
      endswith(
        local.backend_image_uri,
        "/releviz-prod-backend:0123456789abcdef0123456789abcdef01234567"
      ) &&
      endswith(
        local.frontend_image_uri,
        "/releviz-prod-frontend:0123456789abcdef0123456789abcdef01234567"
      )
    )
    error_message = "Backend and frontend task definitions must use separate repositories and immutable Git SHA tags."
  }

  assert {
    condition = (
      length(jsondecode(aws_iam_role_policy.eventbridge_reminders.policy).Statement) == 2 &&
      toset(one([
        for statement in jsondecode(aws_iam_role_policy.eventbridge_reminders.policy).Statement :
        statement.Action if contains(statement.Action, "ecs:RunTask")
      ])) == toset(["ecs:RunTask"]) &&
      one([
        for statement in jsondecode(aws_iam_role_policy.eventbridge_reminders.policy).Statement :
        statement if contains(statement.Action, "ecs:RunTask")
      ]).Resource == "arn:aws:ecs:us-west-2:123456789012:task-definition/releviz-prod-backend-task:*" &&
      toset(one([
        for statement in jsondecode(aws_iam_role_policy.eventbridge_reminders.policy).Statement :
        statement.Action if contains(statement.Action, "iam:PassRole")
      ])) == toset(["iam:PassRole"]) &&
      toset(one([
        for statement in jsondecode(aws_iam_role_policy.eventbridge_reminders.policy).Statement :
        statement if contains(statement.Action, "iam:PassRole")
        ]).Resource) == toset([
        aws_iam_role.ecs_execution.arn,
        aws_iam_role.ecs_task.arn,
      ])
    )
    error_message = "EventBridge may run only the reviewed backend task family and pass only the two ECS task roles."
  }

  assert {
    condition = (
      !aws_ecs_task_definition.backend.enable_fault_injection &&
      !aws_ecs_task_definition.default_admin.enable_fault_injection &&
      !aws_ecs_task_definition.result_worker.enable_fault_injection &&
      !aws_ecs_task_definition.email_worker.enable_fault_injection &&
      !aws_ecs_task_definition.frontend.enable_fault_injection &&
      jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].mountPoints == [] &&
      jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].systemControls == [] &&
      jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].volumesFrom == [] &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].mountPoints == [] &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].systemControls == [] &&
      jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].volumesFrom == [] &&
      jsondecode(aws_ecs_task_definition.result_worker.container_definitions)[0].mountPoints == [] &&
      jsondecode(aws_ecs_task_definition.result_worker.container_definitions)[0].systemControls == [] &&
      jsondecode(aws_ecs_task_definition.result_worker.container_definitions)[0].volumesFrom == [] &&
      jsondecode(aws_ecs_task_definition.email_worker.container_definitions)[0].mountPoints == [] &&
      jsondecode(aws_ecs_task_definition.email_worker.container_definitions)[0].systemControls == [] &&
      jsondecode(aws_ecs_task_definition.email_worker.container_definitions)[0].volumesFrom == [] &&
      jsondecode(aws_ecs_task_definition.frontend.container_definitions)[0].mountPoints == [] &&
      jsondecode(aws_ecs_task_definition.frontend.container_definitions)[0].systemControls == [] &&
      jsondecode(aws_ecs_task_definition.frontend.container_definitions)[0].volumesFrom == []
    )
    error_message = "All ECS task definitions must explicitly match provider-canonical fault-injection and empty container defaults."
  }

  assert {
    condition = (
      length(aws_cloudwatch_metric_alarm.backend_target_5xx.alarm_actions) > 0 &&
      length(aws_cloudwatch_metric_alarm.frontend_target_5xx.alarm_actions) > 0 &&
      length(aws_cloudwatch_metric_alarm.amplify_5xx.alarm_actions) > 0 &&
      contains(aws_cloudwatch_metric_alarm.backend_target_5xx.alarm_actions, var.alarm_action_arns[0]) &&
      contains(aws_cloudwatch_metric_alarm.frontend_target_5xx.alarm_actions, var.alarm_action_arns[0]) &&
      contains(aws_cloudwatch_metric_alarm.amplify_5xx.alarm_actions, var.alarm_action_arns[0]) &&
      contains(aws_cloudwatch_metric_alarm.result_worker_running_tasks.alarm_actions, var.alarm_action_arns[0]) &&
      contains(aws_cloudwatch_metric_alarm.email_worker_running_tasks.alarm_actions, var.alarm_action_arns[0]) &&
      aws_cloudwatch_metric_alarm.result_worker_running_tasks.treat_missing_data == "breaching" &&
      aws_cloudwatch_metric_alarm.email_worker_running_tasks.treat_missing_data == "breaching" &&
      aws_cloudwatch_metric_alarm.result_worker_running_tasks.dimensions.ServiceName == aws_ecs_service.result_worker.name &&
      aws_cloudwatch_metric_alarm.email_worker_running_tasks.dimensions.ServiceName == aws_ecs_service.email_worker.name &&
      contains(aws_cloudwatch_metric_alarm.permanent_email_failures.alarm_actions, var.alarm_action_arns[0]) &&
      contains(aws_cloudwatch_metric_alarm.uncertain_email_outcomes.alarm_actions, var.alarm_action_arns[0]) &&
      aws_cloudwatch_metric_alarm.permanent_email_failures.treat_missing_data == "notBreaching" &&
      aws_cloudwatch_metric_alarm.uncertain_email_outcomes.treat_missing_data == "notBreaching" &&
      aws_cloudwatch_log_metric_filter.permanent_email_failures.log_group_name == aws_cloudwatch_log_group.email_worker.name &&
      aws_cloudwatch_log_metric_filter.uncertain_email_outcomes.log_group_name == aws_cloudwatch_log_group.email_worker.name &&
      aws_cloudwatch_metric_alarm.amplify_5xx.namespace == "AWS/AmplifyHosting" &&
      aws_cloudwatch_metric_alarm.amplify_5xx.metric_name == "5xxErrors" &&
      strcontains(aws_cloudwatch_log_metric_filter.request_exceptions.pattern, "request_exception") &&
      strcontains(aws_cloudwatch_log_metric_filter.permanent_email_failures.pattern, "permanent_failure") &&
      strcontains(aws_cloudwatch_log_metric_filter.uncertain_email_outcomes.pattern, "email_delivery_outcome_uncertain") &&
      strcontains(aws_cloudwatch_log_metric_filter.uncertain_email_outcomes.pattern, "uncertain")
    )
    error_message = "Production must page monitored SNS actions for web services, durable workers, request exceptions, permanent email failures, and uncertain email outcomes."
  }

  assert {
    condition = (
      jsondecode(aws_cloudwatch_event_target.event_reminders.input)
      .containerOverrides[0].command
      == ["python", "manage.py", "send_due_event_reminders", "--window-minutes=20"]
    )
    error_message = "The scheduled reminder task must invoke manage.py at the backend image workdir."
  }
}
