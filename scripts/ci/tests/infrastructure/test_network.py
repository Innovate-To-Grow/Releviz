from unittest import TestCase

from scripts.ci.validate_deployment_contract import (
    production_alb_security_group_errors,
    production_ecs_task_definition_errors,
    production_proxy_configuration_errors,
)


class ProductionNetworkTests(TestCase):
    def test_production_alb_security_group_is_in_place_only(self):
        source = """
resource "aws_security_group" "alb" {
  name        = "releviz-prod-alb-sg"
  description = "Allow public HTTP and HTTPS ingress to the load balancer"

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_security_group" "backend" {
}
"""
        self.assertEqual(production_alb_security_group_errors(source), [])
        self.assertIn(
            "production Terraform changes the immutable live ALB security-group description",
            production_alb_security_group_errors(
                source.replace(
                    "Allow public HTTP and HTTPS ingress to the load balancer",
                    "Allow controlled HTTPS ingress to the load balancer",
                )
            ),
        )
        self.assertIn(
            "production Terraform omits ALB security-group destroy protection",
            production_alb_security_group_errors(
                source.replace("prevent_destroy = true", "prevent_destroy = false")
            ),
        )
        self.assertIn(
            "production Terraform omits public IPv4 HTTPS ingress on the ALB",
            production_alb_security_group_errors(
                source.replace(
                    'cidr_blocks = ["0.0.0.0/0"]',
                    'cidr_blocks = ["10.0.0.0/8"]',
                )
            ),
        )

    def test_production_proxy_configuration_is_one_public_alb_hop(self):
        source = """
environment = [
  { name = "AUTH_TRUSTED_PROXY_COUNT", value = "1" },
]
"""
        self.assertEqual(production_proxy_configuration_errors(source), [])
        self.assertIn(
            "production Terraform must set AUTH_TRUSTED_PROXY_COUNT exactly once to 1",
            production_proxy_configuration_errors(source.replace('value = "1"', 'value = "2"')),
        )

        retired_inputs = {
            'data "aws_ec2_managed_prefix_list" "cloudfront" {\n'
            '  name = "com.amazonaws.global.cloudfront.origin-facing"\n'
            "}": (
                "production Terraform retains the retired AWS-managed CloudFront origin prefix list"
            ),
            "var.restrict_origin_to_cloudfront": (
                "production Terraform retains the retired CloudFront-only origin gate"
            ),
            "var.trust_cloudfront_proxy_chain": (
                "production Terraform retains the retired trusted CloudFront proxy-chain gate"
            ),
            'name = "AUTH_TRUSTED_PROXY_CIDRS"': (
                "production Terraform retains the retired CloudFront CIDR runtime allowlist"
            ),
            'name = "AUTH_TRUSTED_PROXY_CIDR_HOPS"': (
                "production Terraform retains the retired CIDR-verified proxy-hop configuration"
            ),
            "cloudfront_origin_facing.entries": (
                "production Terraform retains the retired CloudFront prefix-list CIDR expansion"
            ),
        }
        for retired_source, expected_error in retired_inputs.items():
            with self.subTest(expected_error=expected_error):
                self.assertIn(
                    expected_error,
                    production_proxy_configuration_errors(f"{source}\n{retired_source}\n"),
                )

    def test_production_ecs_task_definitions_pin_provider_defaults(self):
        task_definition = """
enable_fault_injection = false
mountPoints = []
systemControls = []
volumesFrom = []
"""
        source = task_definition * 5
        self.assertEqual(production_ecs_task_definition_errors(source), [])

        for field, expected_error in {
            "enable_fault_injection = false": (
                "production Terraform must set explicitly disabled ECS fault "
                "injection on all five ECS task definitions"
            ),
            "mountPoints = []": (
                "production Terraform must set canonical empty ECS mount points "
                "on all five ECS task definitions"
            ),
            "systemControls = []": (
                "production Terraform must set canonical empty ECS system controls "
                "on all five ECS task definitions"
            ),
            "volumesFrom = []": (
                "production Terraform must set canonical empty ECS volume sources "
                "on all five ECS task definitions"
            ),
        }.items():
            with self.subTest(field=field):
                self.assertIn(
                    expected_error,
                    production_ecs_task_definition_errors(source.replace(field, "", 1)),
                )
