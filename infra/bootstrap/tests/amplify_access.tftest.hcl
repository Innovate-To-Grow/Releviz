mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

run "amplify_access" {
  command = plan

  variables {
    state_bucket_name                 = "releviz-prod-terraform-state-123456789012"
    production_route53_zone_id        = "Z1234567890"
    production_domain_name            = "releviz.com"
    production_amplify_app_id         = "dsecure123"
    existing_github_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
    production_secret_arns = [
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:django",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:field-key",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:metrics",
      "arn:aws:secretsmanager:us-west-2:123456789012:secret:default-admin-password",
    ]
  }

  assert {
    condition = (
      strcontains(local.production_deploy_policy, "application-autoscaling:ListTagsForResource") &&
      strcontains(local.production_deploy_policy, "elasticloadbalancing:AddListenerCertificates") &&
      strcontains(local.production_deploy_policy, "elasticloadbalancing:RemoveListenerCertificates") &&
      strcontains(local.production_deploy_policy, "amplify:CreateDeployment") &&
      strcontains(local.production_deploy_policy, "amplify:StartDeployment") &&
      strcontains(local.production_deploy_policy, "amplify:CreateDomainAssociation") &&
      strcontains(local.production_deploy_policy, "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate") &&
      strcontains(local.production_deploy_policy, "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main") &&
      strcontains(local.production_deploy_policy, "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/domains/releviz.com") &&
      !strcontains(local.production_deploy_policy, "arn:aws:amplify:us-west-2:123456789012:apps/*") &&
      !strcontains(local.production_deploy_policy, "\"amplify:CreateApp\"") &&
      !strcontains(local.production_deploy_policy, "\"amplify:CreateBranch\"") &&
      !strcontains(local.production_deploy_policy, "\"amplify:TagResource\"") &&
      !strcontains(local.production_deploy_policy, "\"amplify:UntagResource\"") &&
      !strcontains(local.production_deploy_policy, "\"amplify:StartJob\"") &&
      !strcontains(local.production_deploy_policy, "amplify:DeleteApp") &&
      !strcontains(local.production_deploy_policy, "amplify:DeleteBranch") &&
      !strcontains(local.production_deploy_policy, "amplify:DeleteDomainAssociation") &&
      strcontains(local.production_kms_policy, "kms:CreateGrant") &&
      strcontains(local.production_kms_policy, "rds.us-west-2.amazonaws.com") &&
      strcontains(local.production_kms_policy, "secretsmanager.us-west-2.amazonaws.com")
    )
    error_message = "The production role must deploy Amplify branches, read autoscaling tags, and use KMS through RDS and Secrets Manager."
  }

  assert {
    condition = (
      alltrue([
        for action in [
          "amplify:CreateDeployment",
          "amplify:StartDeployment",
        ] :
        contains(one([
          for statement in jsondecode(local.production_deploy_policy).Statement :
          statement.Action
          if statement.Sid == "ManageExactProductionAmplifyBranches"
        ]), action) &&
        contains(one([
          for statement in jsondecode(local.production_deploy_policy).Statement :
          statement.Action
          if statement.Sid == "ManageExactProductionAmplifyDeployments"
        ]), action)
      ]) &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ManageExactProductionAmplifyDeployments"
        ]) == [
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate/deployments/*",
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main/deployments/*",
      ] &&
      contains(one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Action
        if statement.Sid == "ManageExactProductionAmplifyBranches"
      ]), "amplify:ListJobs") &&
      contains(one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Action
        if statement.Sid == "ManageExactProductionAmplifyJobs"
      ]), "amplify:ListJobs") &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ManageExactProductionAmplifyApp"
      ]) == "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123" &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Condition.StringEquals["aws:ResourceTag/Project"]
        if statement.Sid == "ManageExactProductionAmplifyApp"
      ]) == "releviz" &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Condition.StringEquals["aws:ResourceTag/Environment"]
        if statement.Sid == "ManageExactProductionAmplifyApp"
      ]) == "prod" &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ManageExactProductionAmplifyBranches"
        ]) == [
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate",
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main",
      ]
    )
    error_message = "The steady-state role must manage only the exact pre-provisioned app and its two release branches."
  }

  assert {
    condition = (
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ManageExactProductionAmplifyJobs"
        ]) == [
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate/jobs/*",
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main/jobs/*",
      ] &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ManageExactProductionAmplifyDomain"
      ]) == "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/domains/releviz.com"
    )
    error_message = "Manual deployment and ListJobs actions must cover documented and live runtime scopes while remaining limited to the exact release resources."
  }

  assert {
    condition = (
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Action
        if statement.Sid == "DiscoverProductionRoute53HostedZones"
      ]) == ["route53:ListHostedZones"] &&
      one([
        for statement in jsondecode(local.production_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "DiscoverProductionRoute53HostedZones"
      ]) == "*"
    )
    error_message = "Amplify domain association must discover Route53 hosted zones with only the required account-level list action."
  }
}
