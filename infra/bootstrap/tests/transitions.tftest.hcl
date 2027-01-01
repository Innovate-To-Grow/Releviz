mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

variables {
  production_route53_zone_id        = "Z1234567890"
  existing_github_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
}

run "bootstrap_plan_before_amplify_provisioning" {
  command = plan

  variables {
    state_bucket_name         = "releviz-prod-terraform-state-123456789012"
    production_domain_name    = "releviz.com"
    production_amplify_app_id = ""
    production_secret_arns = [
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:django",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:field-key",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:default-admin-password",
    ]
  }

  assert {
    condition = (
      length(local.production_amplify_policy_statements) == 0 &&
      !strcontains(local.production_deploy_policy, "\"amplify:") &&
      length(local.production_frontend_amplify_policy_statements) == 0 &&
      !strcontains(local.production_frontend_deploy_policy, "\"amplify:")
    )
    error_message = "Before the exact app ID is registered, neither GitHub role may have Amplify API permissions."
  }
}

run "reject_duplicate_production_secret_arns" {
  command = plan

  variables {
    production_secret_arns = [
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:django",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:field-key",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics",
    ]
  }

  expect_failures = [var.production_secret_arns]
}

run "reject_invalid_production_secret_arn" {
  command = plan

  variables {
    production_secret_arns = [
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:django",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:field-key",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics",
      "not-a-secrets-manager-arn",
    ]
  }

  expect_failures = [var.production_secret_arns]
}
