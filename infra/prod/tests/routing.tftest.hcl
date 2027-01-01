mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

run "routing" {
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
      length(aws_amplify_domain_association.frontend) == 1 &&
      aws_amplify_domain_association.frontend[0].domain_name == var.custom_domain &&
      !aws_amplify_domain_association.frontend[0].wait_for_verification &&
      one(aws_amplify_domain_association.frontend[0].sub_domain).branch_name == "main" &&
      one(aws_amplify_domain_association.frontend[0].sub_domain).prefix == ""
    )
    error_message = "The reviewed Amplify cutover must associate only the production branch with the canonical hostname."
  }

  assert {
    condition = (
      aws_amplify_app.frontend.name == "releviz-prod-frontend" &&
      aws_amplify_app.frontend.platform == "WEB" &&
      !aws_amplify_app.frontend.enable_branch_auto_build &&
      aws_amplify_app.frontend.cache_config[0].type == "AMPLIFY_MANAGED" &&
      !aws_amplify_branch.candidate.enable_auto_build &&
      !aws_amplify_branch.production.enable_auto_build &&
      aws_amplify_branch.candidate.stage == "BETA" &&
      aws_amplify_branch.production.stage == "PRODUCTION"
    )
    error_message = "Amplify must be a cookie-aware static WEB app with manual candidate and production branches."
  }

  assert {
    condition = (
      jsondecode(aws_amplify_app.frontend.custom_headers).customHeaders == local.amplify_custom_headers &&
      length(local.amplify_custom_headers) == 1 &&
      one(local.amplify_custom_headers).pattern == "**" &&
      length(one(local.amplify_custom_headers).headers) == 5 &&
      toset([
        for header in one(local.amplify_custom_headers).headers :
        "${header.key}|${header.value}"
        ]) == toset([
        "Strict-Transport-Security|max-age=31536000; includeSubDomains",
        "X-Content-Type-Options|nosniff",
        "X-Frame-Options|DENY",
        "Referrer-Policy|no-referrer",
        "Content-Security-Policy|default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://api.releviz.com https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com; form-action 'self'; upgrade-insecure-requests;",
      ])
    )
    error_message = "Amplify custom headers must use the reviewed semantic policy and preserve all five production security headers."
  }

  assert {
    condition = (
      alltrue([
        for rule in aws_amplify_app.frontend.custom_rule :
        !startswith(rule.target, "https://") &&
        !contains(["/api", "/api/<*>", "/authn", "/authn/<*>", "/admin", "/admin/<*>", "/static", "/static/<*>"], rule.source)
      ]) &&
      alltrue([
        for route in local.amplify_static_routes :
        contains(
          [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
          "/${route}/|/${route}|301"
        )
      ]) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/sign-in|/login|301"
      ) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/sign-in/|/login|301"
      ) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/sign-in/<*>|/login|301"
      ) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/sign-up|/signup|301"
      ) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/sign-up/|/signup|301"
      ) &&
      contains(
        [for rule in aws_amplify_app.frontend.custom_rule : "${rule.source}|${rule.target}|${rule.status}"],
        "/sign-up/<*>|/signup|301"
      )
    )
    error_message = "Amplify must preserve static-route redirects without proxying API, auth, admin, or static backend paths."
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
    error_message = "Amplify must serve the exported Next 404 document through exactly one final 404 rewrite, never a redirect."
  }

  assert {
    condition = (
      aws_route53_record.api.name == "api.releviz.com" &&
      aws_route53_record.api.alias[0].name == aws_lb.app.dns_name &&
      aws_lb_listener_certificate.api.certificate_arn == aws_acm_certificate_validation.api.certificate_arn &&
      toset(one(aws_lb_listener_rule.backend_api_host.condition).host_header[0].values) == toset(["api.releviz.com"]) &&
      length(aws_lb_listener_rule.backend) == 0 &&
      length(aws_route53_record.origin) == 0
    )
    error_message = "The API hostname must have an ALB alias, validated SNI certificate, and host-wide backend routing without legacy origin resources."
  }

  assert {
    condition = (
      aws_security_group.alb.description ==
      "Allow public HTTP and HTTPS ingress to the load balancer"
    )
    error_message = "The attached production ALB security group must retain its deployed ForceNew description."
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
    error_message = "Amplify reverse proxy traffic requires public HTTPS and a single non-forgeable ALB-appended XFF hop."
  }
}
