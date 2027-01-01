import json
from unittest import TestCase

from scripts.ci.validate_deployment_contract import (
    production_amplify_custom_headers_errors,
    production_amplify_custom_headers_policy_errors,
)


class AmplifyHeaderTests(TestCase):
    def test_production_amplify_headers_ignore_only_formatting_drift(self):
        source = """
locals {
  amplify_custom_headers = []
}

resource "aws_amplify_app" "frontend" {
  custom_headers = file("${path.module}/amplify-custom-headers.json")

  lifecycle {
    ignore_changes = [custom_headers]

    postcondition {
      condition = try(
        jsonencode(try(
          yamldecode(self.custom_headers).customHeaders,
          yamldecode(self.custom_headers),
        )) == jsonencode(local.amplify_custom_headers),
        false,
      )
      error_message = "semantic drift"
    }
  }
}

resource "aws_amplify_branch" "candidate" {
}
"""
        self.assertEqual(production_amplify_custom_headers_errors(source), [])

        cases = (
            (
                "ignore_changes = [custom_headers]",
                "ignore_changes = []",
                (
                    "production Terraform does not suppress provider-only Amplify "
                    "custom-header formatting drift"
                ),
            ),
            (
                "yamldecode(self.custom_headers).customHeaders",
                "yamldecode(self.custom_headers).unexpected",
                (
                    "production Terraform does not reject semantic JSON or YAML drift in live "
                    "Amplify custom headers"
                ),
            ),
            (
                "yamldecode(self.custom_headers),",
                "[],",
                (
                    "production Terraform does not reject semantic JSON or YAML drift in live "
                    "Amplify custom headers"
                ),
            ),
            (
                "yamldecode(self.custom_headers),",
                "yamldecode(self.custom_headers).customHeaders,",
                (
                    "production Terraform does not reject semantic JSON or YAML drift in live "
                    "Amplify custom headers"
                ),
            ),
            (
                'custom_headers = file("${path.module}/amplify-custom-headers.json")',
                "custom_headers = jsonencode(local.amplify_custom_headers)",
                (
                    "production Terraform does not render Amplify custom headers from the "
                    "reviewed policy file"
                ),
            ),
            (
                "false,\n      )",
                "true,\n      )",
                (
                    "production Terraform does not reject semantic JSON or YAML drift in live "
                    "Amplify custom headers"
                ),
            ),
        )
        for expected, replacement, error in cases:
            with self.subTest(expected=expected):
                self.assertIn(
                    error,
                    production_amplify_custom_headers_errors(source.replace(expected, replacement)),
                )

        misplaced_guard = (
            source.replace(
                "ignore_changes = [custom_headers]",
                "ignore_changes = []",
                1,
            ).replace(
                "yamldecode(self.custom_headers).customHeaders",
                "yamldecode(self.custom_headers).unexpected",
                1,
            )
            + """
resource "terraform_data" "decoy" {
  lifecycle {
    ignore_changes = [custom_headers]
    postcondition {
      condition = try(
        jsonencode(try(
          yamldecode(self.custom_headers).customHeaders,
          yamldecode(self.custom_headers),
        )) == jsonencode(local.amplify_custom_headers),
        false,
      )
      error_message = "semantic drift"
    }
  }
}
"""
        )
        misplaced_errors = production_amplify_custom_headers_errors(misplaced_guard)
        self.assertIn(
            (
                "production Terraform does not suppress provider-only Amplify "
                "custom-header formatting drift"
            ),
            misplaced_errors,
        )
        self.assertIn(
            (
                "production Terraform does not reject semantic JSON or YAML drift in live "
                "Amplify custom headers"
            ),
            misplaced_errors,
        )

    def test_production_amplify_headers_policy_has_top_level_custom_headers(self):
        valid_policy = {
            "customHeaders": [
                {
                    "pattern": "**",
                    "headers": [
                        {
                            "key": "Content-Security-Policy",
                            "value": (
                                "default-src 'self'; base-uri 'self'; object-src 'none'; "
                                "frame-ancestors 'none'; script-src 'self' 'unsafe-inline' "
                                "https://challenges.cloudflare.com; connect-src 'self' "
                                "https://api.releviz.com https://challenges.cloudflare.com; "
                                "frame-src 'self' https://challenges.cloudflare.com; "
                                "form-action 'self'; upgrade-insecure-requests;"
                            ),
                        }
                    ],
                }
            ]
        }
        self.assertEqual(
            production_amplify_custom_headers_policy_errors(json.dumps(valid_policy)),
            [],
        )
        self.assertEqual(
            production_amplify_custom_headers_policy_errors("not-json"),
            ["production Amplify custom-header policy is not valid JSON"],
        )
        self.assertEqual(
            production_amplify_custom_headers_policy_errors("[]"),
            ["production Amplify custom-header policy must be a top-level JSON object"],
        )
        self.assertEqual(
            production_amplify_custom_headers_policy_errors(json.dumps({"headers": []})),
            ["production Amplify custom-header policy omits the top-level customHeaders list"],
        )
        self.assertEqual(
            production_amplify_custom_headers_policy_errors(json.dumps({"customHeaders": []})),
            ["production Amplify custom-header policy must contain one global policy"],
        )
        unsafe_policy = json.loads(json.dumps(valid_policy))
        unsafe_policy["customHeaders"][0]["headers"][0]["value"] += " script-src 'unsafe-eval'"
        self.assertIn(
            "production Amplify CSP retains forbidden source 'unsafe-eval'",
            production_amplify_custom_headers_policy_errors(json.dumps(unsafe_policy)),
        )
