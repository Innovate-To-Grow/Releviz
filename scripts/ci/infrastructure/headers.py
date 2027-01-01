"""Amplify header policy and its Terraform ownership."""

from __future__ import annotations

import json
import re


def production_amplify_custom_headers_policy_errors(source: str) -> list[str]:
    """Require the reviewed policy shape accepted by Amplify's customHeaders API."""

    try:
        payload = json.loads(source)
    except json.JSONDecodeError:
        return ["production Amplify custom-header policy is not valid JSON"]

    if not isinstance(payload, dict):
        return ["production Amplify custom-header policy must be a top-level JSON object"]
    if not isinstance(payload.get("customHeaders"), list):
        return ["production Amplify custom-header policy omits the top-level customHeaders list"]
    policies = payload["customHeaders"]
    if len(policies) != 1 or policies[0].get("pattern") != "**":
        return ["production Amplify custom-header policy must contain one global policy"]
    headers = policies[0].get("headers")
    if not isinstance(headers, list):
        return ["production Amplify custom-header policy omits its headers list"]
    csp_values = [
        header.get("value")
        for header in headers
        if isinstance(header, dict) and header.get("key") == "Content-Security-Policy"
    ]
    if len(csp_values) != 1 or not isinstance(csp_values[0], str):
        return ["production Amplify custom-header policy must contain one CSP string"]

    csp = csp_values[0]
    errors: list[str] = []
    for forbidden in ("'unsafe-eval'", "esm.run", "blob:", " ws:", " wss:"):
        if forbidden in csp:
            errors.append(f"production Amplify CSP retains forbidden source {forbidden.strip()}")
    required_directives = (
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
        "connect-src 'self' https://api.releviz.com https://challenges.cloudflare.com",
        "frame-src 'self' https://challenges.cloudflare.com",
        "form-action 'self'",
        "upgrade-insecure-requests",
    )
    for directive in required_directives:
        if directive not in csp:
            errors.append(f"production Amplify CSP omits reviewed directive: {directive}")
    return errors


def production_amplify_custom_headers_errors(terraform_source: str) -> list[str]:
    """Require format-insensitive but semantic Amplify header drift detection."""

    start = re.search(
        r'resource\s+"aws_amplify_app"\s+"frontend"\s*\{',
        terraform_source,
    )
    if start is None:
        return ["production Terraform omits the Amplify frontend app"]

    end = re.search(
        r'resource\s+"aws_amplify_branch"\s+"candidate"\s*\{',
        terraform_source[start.end() :],
    )
    if end is None:
        return ["production Terraform cannot isolate the Amplify frontend app block"]

    block = terraform_source[start.start() : start.end() + end.start()]
    errors: list[str] = []
    if not re.search(
        (
            r"(?m)^[ \t]*custom_headers\s*=\s*"
            r"file\(\s*\"\$\{path\.module\}/amplify-custom-headers\.json\"\s*\)[ \t]*$"
        ),
        block,
    ):
        errors.append(
            "production Terraform does not render Amplify custom headers from "
            "the reviewed policy file"
        )
    if not re.search(
        r"(?m)^[ \t]*ignore_changes\s*=\s*\[\s*custom_headers\s*\][ \t]*$",
        block,
    ):
        errors.append(
            "production Terraform does not suppress provider-only Amplify "
            "custom-header formatting drift"
        )

    postconditions = re.findall(
        r"(?ms)^[ \t]*postcondition\s*\{(?P<body>[^{}]*)^[ \t]*\}",
        block,
    )
    semantic_patterns = (
        r"(?m)^[ \t]*condition\s*=\s*try\(",
        r"jsonencode\(\s*try\(",
        (
            r"(?m)^[ \t]*yamldecode\(\s*self\.custom_headers\s*\)"
            r"\.customHeaders,[ \t]*$"
        ),
        r"(?m)^[ \t]*yamldecode\(\s*self\.custom_headers\s*\),[ \t]*$",
        r"\)\s*==\s*jsonencode\(\s*local\.amplify_custom_headers\s*\)",
        r"(?m)^[ \t]*false,[ \t]*$",
    )
    if not any(
        all(re.search(pattern, postcondition) for pattern in semantic_patterns)
        for postcondition in postconditions
    ):
        errors.append(
            "production Terraform does not reject semantic JSON or YAML drift "
            "in live Amplify custom headers"
        )
    return errors
