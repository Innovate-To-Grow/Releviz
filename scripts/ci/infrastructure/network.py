"""Production ALB, proxy and ECS network settings."""

from __future__ import annotations

import re


def production_alb_security_group_errors(terraform_source: str) -> list[str]:
    start = re.search(
        r'resource\s+"aws_security_group"\s+"alb"\s*\{',
        terraform_source,
    )
    if start is None:
        return ["production Terraform omits the ALB security group"]

    end = re.search(
        r'resource\s+"aws_security_group"\s+"backend"\s*\{',
        terraform_source[start.end() :],
    )
    if end is None:
        return ["production Terraform cannot isolate the ALB security-group block"]

    block = terraform_source[start.start() : start.end() + end.start()]
    errors: list[str] = []
    if not re.search(
        r'description\s*=\s*"Allow public HTTP and HTTPS ingress to the load balancer"',
        block,
    ):
        errors.append(
            "production Terraform changes the immutable live ALB security-group description"
        )
    if not re.search(
        r"lifecycle\s*\{\s*prevent_destroy\s*=\s*true\s*\}",
        block,
    ):
        errors.append("production Terraform omits ALB security-group destroy protection")
    ingress_blocks = re.findall(r"ingress\s*\{(?P<body>[^{}]*)\}", block)
    public_https_patterns = (
        r"from_port\s*=\s*443",
        r"to_port\s*=\s*443",
        r'protocol\s*=\s*"tcp"',
        r'cidr_blocks\s*=\s*\[\s*"0\.0\.0\.0/0"\s*\]',
    )
    if not any(
        all(re.search(pattern, ingress) for pattern in public_https_patterns)
        for ingress in ingress_blocks
    ):
        errors.append("production Terraform omits public IPv4 HTTPS ingress on the ALB")
    return errors


def production_proxy_configuration_errors(terraform_source: str) -> list[str]:
    """Reject the retired CloudFront-origin proxy model."""

    errors: list[str] = []
    trusted_proxy_counts = re.findall(
        (
            r'\{\s*name\s*=\s*"AUTH_TRUSTED_PROXY_COUNT"\s*,'
            r'\s*value\s*=\s*"([^"]+)"\s*\}'
        ),
        terraform_source,
    )
    if trusted_proxy_counts != ["1"]:
        errors.append("production Terraform must set AUTH_TRUSTED_PROXY_COUNT exactly once to 1")

    forbidden_patterns = {
        r"com\.amazonaws\.global\.cloudfront\.origin-facing": (
            "the retired AWS-managed CloudFront origin prefix list"
        ),
        r"(?:var\.)?restrict_origin_to_cloudfront": ("the retired CloudFront-only origin gate"),
        r"(?:var\.)?trust_cloudfront_proxy_chain": (
            "the retired trusted CloudFront proxy-chain gate"
        ),
        r"AUTH_TRUSTED_PROXY_CIDRS": ("the retired CloudFront CIDR runtime allowlist"),
        r"AUTH_TRUSTED_PROXY_CIDR_HOPS": ("the retired CIDR-verified proxy-hop configuration"),
        r"cloudfront_origin_facing\.entries": ("the retired CloudFront prefix-list CIDR expansion"),
    }
    for pattern, description in forbidden_patterns.items():
        if re.search(pattern, terraform_source):
            errors.append(f"production Terraform retains {description}")
    return errors


def production_ecs_task_definition_errors(terraform_source: str) -> list[str]:
    """Keep AWS provider defaults stable across the two-phase production plan."""

    errors: list[str] = []
    canonical_defaults = {
        r"(?m)^[ \t]*enable_fault_injection\s*=\s*false[ \t]*$": (
            "explicitly disabled ECS fault injection"
        ),
        r"(?m)^[ \t]*mountPoints\s*=\s*\[\][ \t]*$": ("canonical empty ECS mount points"),
        r"(?m)^[ \t]*systemControls\s*=\s*\[\][ \t]*$": ("canonical empty ECS system controls"),
        r"(?m)^[ \t]*volumesFrom\s*=\s*\[\][ \t]*$": ("canonical empty ECS volume sources"),
    }
    for pattern, description in canonical_defaults.items():
        if len(re.findall(pattern, terraform_source)) != 5:
            errors.append(
                f"production Terraform must set {description} on all five ECS task definitions"
            )
    return errors
