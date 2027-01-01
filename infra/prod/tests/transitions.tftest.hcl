mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

variables {
  backend_image_tag                 = "0123456789abcdef0123456789abcdef01234567"
  frontend_image_tag                = "0123456789abcdef0123456789abcdef01234567"
  django_secret_key_arn             = "arn:aws:secretsmanager:us-west-2:123456789012:secret:django"
  django_field_encryption_key_arn   = "arn:aws:secretsmanager:us-west-2:123456789012:secret:field-key"
  metrics_bearer_token_arn          = "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics"
  default_admin_password_secret_arn = "arn:aws:secretsmanager:us-west-2:123456789012:secret:releviz/prod/default-admin-password-Ab12Cd"
  alarm_action_arns                 = ["arn:aws:sns:us-west-2:123456789012:production-alerts"]
  amplify_app_id                    = "dtest"
  custom_domain                     = "releviz.com"
  route53_zone_id                   = "Z1234567890"
  existing_acm_certificate_arn      = "arn:aws:acm:us-west-2:123456789012:certificate/test"
}

run "production_plan_before_amplify_domain_cutover" {
  command = plan

  variables {
    enable_amplify_domain         = false
    enable_amplify_not_found_rule = false
  }

  assert {
    condition = (
      length(aws_amplify_domain_association.frontend) == 0 &&
      aws_route53_record.api.name == "api.releviz.com" &&
      length(aws_route53_record.origin) == 0
    )
    error_message = "The initial apply must leave the frontend domain unassociated while provisioning the stable API hostname."
  }

  assert {
    condition = (
      length([
        for rule in aws_amplify_app.frontend.custom_rule : rule
        if rule.source == "/<*>"
      ]) == 0
    )
    error_message = "The pre-cutover plan must not add the Amplify not-found rule until the release workflow enables it."
  }

  assert {
    condition = (
      length([
        for rule in aws_security_group.alb.ingress : rule
        if contains(coalesce(rule.cidr_blocks, []), "0.0.0.0/0") && rule.from_port == 443
      ]) == 1 &&
      length([
        for rule in aws_security_group.alb.ingress : rule
        if length(coalesce(rule.prefix_list_ids, [])) > 0
      ]) == 0 &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
        environment.value if environment.name == "AUTH_TRUSTED_PROXY_COUNT"
      ]) == "1" &&
      length([
        for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
        environment if contains(
          ["AUTH_TRUSTED_PROXY_CIDRS", "AUTH_TRUSTED_PROXY_CIDR_HOPS"],
          environment.name
        )
      ]) == 0 &&
      aws_lb.app.xff_header_processing_mode == "append" &&
      !aws_lb.app.enable_xff_client_port
    )
    error_message = "The pre-cutover API must use public HTTPS and one trusted ALB hop."
  }
}

run "production_api_subdomain_transition" {
  command = plan

  variables {
    enable_amplify_domain           = true
    enable_legacy_api_compatibility = true
  }

  assert {
    condition = (
      aws_lb_target_group.backend.health_check[0].path == "/api/health" &&
      length(aws_lb_listener_rule.backend) == 1 &&
      length(aws_route53_record.origin) == 1 &&
      aws_route53_record.origin[0].name == "origin.releviz.com" &&
      aws_route53_record.api.name == "api.releviz.com"
    )
    error_message = "The migration plan must preserve the old health path and origin while adding the API hostname."
  }

  assert {
    condition = (
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/api/<*>|https://origin.releviz.com/api/<*>|200"
      ) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/admin/<*>|https://origin.releviz.com/admin/<*>|200"
      ) &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
        environment.value if environment.name == "ENABLE_LEGACY_API_PREFIX"
      ]) == "1" &&
      length([
        for environment in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].environment :
        environment if environment.name == "ENABLE_LEGACY_API_PREFIX"
      ]) == 0 &&
      one([
        for environment in jsondecode(aws_ecs_task_definition.default_admin.container_definitions)[0].environment :
        environment.value if environment.name == "BACKEND_URL"
      ]) == "https://api.releviz.com"
      && one([
        for environment in jsondecode(aws_ecs_task_definition.frontend.container_definitions)[0].environment :
        environment.value if environment.name == "BACKEND_URL"
      ]) == "https://releviz.com"
      && contains(
        split(
          ",",
          one([
            for environment in jsondecode(aws_ecs_task_definition.backend.container_definitions)[0].environment :
            environment.value if environment.name == "DJANGO_ALLOWED_HOSTS"
          ]),
        ),
        "releviz.com",
      )
    )
    error_message = "The migration plan must preserve the frontend host, old Amplify rollback routes, and the Django /api alias until the new frontend passes smoke tests."
  }

  assert {
    condition = (
      length([
        for rule in aws_amplify_app.frontend.custom_rule : rule
        if rule.source == "/<*>"
      ]) == 1 &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/<*>|/404.html|404-200"
      ) &&
      aws_amplify_app.frontend.custom_rule[length(aws_amplify_app.frontend.custom_rule) - 1].source == "/<*>"
    )
    error_message = "The migration plan must keep the exported Next 404 catch-all rule last so the legacy proxy rules still win."
  }
}

run "reject_reused_default_admin_secret" {
  command = plan

  variables {
    django_secret_key_arn = "arn:aws:secretsmanager:us-west-2:123456789012:secret:releviz/prod/default-admin-password-Ab12Cd"
  }

  expect_failures = [check.application_secret_arns_are_distinct]
}
