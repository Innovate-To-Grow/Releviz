mock_data "aws_caller_identity" {
  defaults = {
    account_id = "123456789012"
    arn        = "arn:aws:iam::123456789012:role/terraform-test"
    user_id    = "AROATEST"
  }
}

mock_data "aws_partition" {
  defaults = {
    partition  = "aws"
    dns_suffix = "amazonaws.com"
  }
}

mock_data "aws_availability_zones" {
  defaults = {
    names = ["us-west-2a", "us-west-2b", "us-west-2c"]
  }
}

mock_data "aws_kms_alias" {
  defaults = {
    arn            = "arn:aws:kms:us-west-2:123456789012:alias/aws/mock"
    target_key_arn = "arn:aws:kms:us-west-2:123456789012:key/test"
    target_key_id  = "test"
  }
}

mock_resource "aws_acm_certificate" {
  defaults = {
    arn         = "arn:aws:acm:us-west-2:123456789012:certificate/api"
    domain_name = "api.releviz.com"
    domain_validation_options = [{
      domain_name           = "api.releviz.com"
      resource_record_name  = "_validation.api.releviz.com"
      resource_record_type  = "CNAME"
      resource_record_value = "_validation.acm-validations.aws"
    }]
  }
}

mock_resource "aws_acm_certificate_validation" {
  defaults = {
    certificate_arn = "arn:aws:acm:us-west-2:123456789012:certificate/api"
  }
}

override_resource {
  target = aws_amplify_app.frontend
  values = {
    arn            = "arn:aws:amplify:us-west-2:123456789012:apps/dtest"
    default_domain = "dtest.amplifyapp.com"
    id             = "dtest"
  }
}

override_resource {
  target = aws_amplify_branch.candidate
  values = {
    arn = "arn:aws:amplify:us-west-2:123456789012:apps/dtest/branches/candidate"
  }
}

override_resource {
  target = aws_amplify_branch.production
  values = {
    arn = "arn:aws:amplify:us-west-2:123456789012:apps/dtest/branches/main"
  }
}

override_resource {
  target = aws_iam_role.ecs_execution
  values = {
    arn = "arn:aws:iam::123456789012:role/releviz-prod-ecs-execution-role"
  }
}

override_resource {
  target = aws_iam_role.ecs_task
  values = {
    arn = "arn:aws:iam::123456789012:role/releviz-prod-ecs-task-role"
  }
}

mock_resource "aws_lb" {
  defaults = {
    arn        = "arn:aws:elasticloadbalancing:us-west-2:123456789012:loadbalancer/app/releviz-prod/test"
    arn_suffix = "app/releviz-prod/test"
    dns_name   = "releviz-prod-alb.us-west-2.elb.amazonaws.com"
    id         = "arn:aws:elasticloadbalancing:us-west-2:123456789012:loadbalancer/app/releviz-prod/test"
    zone_id    = "ZALB123456"
  }
}

mock_resource "aws_db_instance" {
  defaults = {
    address = "production-db.example.internal"
    port    = 5432
    master_user_secret = [{
      kms_key_id    = "arn:aws:kms:us-west-2:123456789012:key/test"
      secret_arn    = "arn:aws:secretsmanager:us-west-2:123456789012:secret:rds-master"
      secret_status = "active"
    }]
  }
}
