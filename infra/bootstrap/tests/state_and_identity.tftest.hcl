mock_provider "aws" {
  source          = "./tests"
  override_during = plan
}

run "state_and_identity" {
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
      aws_s3_bucket_versioning.terraform_state.versioning_configuration[0].status == "Enabled" &&
      alltrue([
        for rule in aws_s3_bucket_server_side_encryption_configuration.terraform_state.rule :
        alltrue([
          for encryption in rule.apply_server_side_encryption_by_default :
          encryption.sse_algorithm == "AES256"
        ])
      ]) &&
      aws_s3_bucket_public_access_block.terraform_state.block_public_acls &&
      aws_s3_bucket_public_access_block.terraform_state.block_public_policy &&
      aws_s3_bucket_public_access_block.terraform_state.ignore_public_acls &&
      aws_s3_bucket_public_access_block.terraform_state.restrict_public_buckets
    )
    error_message = "Terraform state must be versioned, encrypted, and private."
  }

  assert {
    condition = (
      strcontains(aws_iam_role.production_deploy.assume_role_policy, "repo:Innovate-To-Grow/Releviz:environment:AWS ECS - Prod") &&
      strcontains(aws_iam_role.production_deploy.assume_role_policy, "sts.amazonaws.com") &&
      strcontains(aws_iam_role.production_deploy.assume_role_policy, var.existing_github_oidc_provider_arn)
    )
    error_message = "The production role must trust only the repository's AWS ECS - Prod Environment through the shared GitHub OIDC provider."
  }

  assert {
    condition = (
      strcontains(aws_iam_role.production_frontend_deploy.assume_role_policy, "repo:Innovate-To-Grow/Releviz:environment:AWS Amplify - Prod") &&
      !strcontains(aws_iam_role.production_frontend_deploy.assume_role_policy, "AWS ECS - Prod") &&
      !strcontains(aws_iam_role.production_deploy.assume_role_policy, "AWS Amplify - Prod") &&
      strcontains(aws_iam_role.production_frontend_deploy.assume_role_policy, "sts.amazonaws.com") &&
      strcontains(aws_iam_role.production_frontend_deploy.assume_role_policy, var.existing_github_oidc_provider_arn)
    )
    error_message = "The frontend role must trust only the repository's AWS Amplify - Prod Environment through the shared GitHub OIDC provider, and neither release role may trust the other's Environment."
  }

  assert {
    condition     = aws_iam_role.production_frontend_deploy.max_session_duration == 3600
    error_message = "The frontend OIDC role must allow exactly the one-hour credentials the release preflight requests."
  }

  assert {
    condition = (
      length(local.production_frontend_deploy_policy) <= 10240 &&
      alltrue([
        for prefix in [
          "\"ecs:", "\"secretsmanager:", "\"s3:", "\"rds:", "\"iam:", "\"kms:", "\"ec2:",
          "\"elasticloadbalancing:", "\"logs:", "\"events:", "\"cloudwatch:",
          "\"application-autoscaling:", "\"dynamodb:", "\"acm:",
        ] : !strcontains(local.production_frontend_deploy_policy, prefix)
      ]) &&
      !strcontains(local.production_frontend_deploy_policy, "route53:ChangeResourceRecordSets") &&
      !strcontains(local.production_frontend_deploy_policy, "route53:ListHostedZones") &&
      !strcontains(local.production_frontend_deploy_policy, "amplify:CreateDomainAssociation") &&
      !strcontains(local.production_frontend_deploy_policy, "amplify:UpdateDomainAssociation") &&
      !strcontains(local.production_frontend_deploy_policy, "amplify:UpdateBranch") &&
      !strcontains(local.production_frontend_deploy_policy, "\"amplify:CreateApp\"") &&
      !strcontains(local.production_frontend_deploy_policy, "\"amplify:CreateBranch\"") &&
      !strcontains(local.production_frontend_deploy_policy, "amplify:Delete") &&
      !strcontains(local.production_frontend_deploy_policy, "\"amplify:StartJob\"") &&
      !strcontains(local.production_frontend_deploy_policy, "arn:aws:amplify:us-west-2:123456789012:apps/*") &&
      !strcontains(local.production_frontend_deploy_policy, "repository/releviz-prod-*") &&
      !strcontains(local.production_frontend_deploy_policy, "repository/releviz-prod-backend")
    )
    error_message = "The frontend role must stay within Amplify releases, the exact fallback image, and a DNS read: no ECS, RDS, secret, KMS, state, DNS-write, domain-association, branch-setting, or backend-image permissions."
  }

  assert {
    condition = (
      alltrue([
        for action in [
          "amplify:GetApp",
          "amplify:UpdateApp",
          "amplify:GetBranch",
          "amplify:CreateDeployment",
          "amplify:StartDeployment",
          "amplify:GetJob",
          "amplify:ListJobs",
          "amplify:StopJob",
          "amplify:GetDomainAssociation",
          "ecr:PutImage",
          "route53:ListResourceRecordSets",
        ] : strcontains(local.production_frontend_deploy_policy, "\"${action}\"")
      ]) &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ImmutableProductionFrontendImages"
      ]) == "arn:aws:ecr:us-west-2:123456789012:repository/releviz-prod-frontend" &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ReadProductionDnsAlias"
      ]) == "arn:aws:route53:::hostedzone/Z1234567890" &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ReleaseExactProductionAmplifyBranches"
        ]) == [
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate",
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main",
      ] &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ReleaseExactProductionAmplifyDeployments"
        ]) == [
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate/deployments/*",
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main/deployments/*",
      ] &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ReleaseExactProductionAmplifyJobs"
        ]) == [
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/candidate/jobs/*",
        "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/branches/main/jobs/*",
      ] &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Resource
        if statement.Sid == "ReadExactProductionAmplifyDomain"
      ]) == "arn:aws:amplify:us-west-2:123456789012:apps/dsecure123/domains/releviz.com" &&
      one([
        for statement in jsondecode(local.production_frontend_deploy_policy).Statement :
        statement.Condition.StringEquals["aws:ResourceTag/Project"]
        if statement.Sid == "ReleaseExactProductionAmplifyApp"
      ]) == "releviz"
    )
    error_message = "The frontend role must deploy exactly the two release branches of the pre-provisioned app, push exactly the fallback frontend image, and read exactly the production hosted zone."
  }

  assert {
    condition = (
      length(local.production_deploy_policy) <= 10240 &&
      length(local.production_kms_policy) <= 10240 &&
      length(local.production_deploy_policy) + length(local.production_kms_policy) < 10240 &&
      !strcontains(local.production_deploy_policy, "AdministratorAccess") &&
      !strcontains(local.production_deploy_policy, "iam:*")
    )
    error_message = "The production deploy and KMS inline policies must individually fit, and collectively stay below, the 10,240-character per-role AWS limit while remaining narrower than administrator IAM access."
  }

  assert {
    condition = (
      strcontains(local.production_deploy_policy, "s3:GetEncryptionConfiguration") &&
      !strcontains(local.production_deploy_policy, "s3:GetBucketEncryption")
    )
    error_message = "The production role must use the IAM action required to inspect state-bucket encryption."
  }

  assert {
    condition     = aws_iam_role.production_deploy.max_session_duration == 10800
    error_message = "The production OIDC role must outlive the bounded two-hour release workflow."
  }
}
