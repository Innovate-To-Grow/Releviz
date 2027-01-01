"""Bootstrap state, identity and role requirements."""

from __future__ import annotations

import re
from pathlib import Path

from scripts.ci.release.paths import BOOTSTRAP_TERRAFORM, ROOT


def bootstrap_infrastructure_errors(root: Path) -> list[str]:
    errors: list[str] = []
    bootstrap_terraform = (root / BOOTSTRAP_TERRAFORM.relative_to(ROOT)).read_text(encoding="utf-8")
    for pattern, description in {
        r'backend\s+"s3"\s*\{\s*\}': "an S3 backend declaration for migrated bootstrap state",
        r"existing_github_oidc_provider_arn": "an explicit shared GitHub OIDC provider input",
        r"from\s*=\s*aws_iam_openid_connect_provider\.github": (
            "a non-destructive legacy OIDC state removal"
        ),
        r"destroy\s*=\s*false": "a shared OIDC provider preservation guard",
        r'"route53:ListHostedZones"': (
            "the observed Amplify Route53 hosted-zone discovery permission"
        ),
        r"length\(var\.production_secret_arns\)\s*>=\s*4": (
            "metadata access for all four production application secrets"
        ),
        r'Sid\s*=\s*"RunProductionDefaultAdminTask"': (
            "a separate default-admin task launch permission"
        ),
        (
            r"task-definition/releviz-prod-default-admin-task:\*"
        ): "a task-family-scoped default-admin launch permission",
        (
            r'ArnEquals\s*=\s*\{[\s\S]{0,160}"ecs:cluster"'
            r"\s*=\s*local\.production_cluster_arn"
        ): "an exact production-cluster condition on the default-admin task",
        r'Sid\s*=\s*"StopProductionDefaultAdminTask"': (
            "a separate tagged default-admin task cleanup permission"
        ),
        r"task/releviz-prod-cluster/\*": (
            "a production-cluster task scope for default-admin cleanup"
        ),
        r'"aws:RequestTag/Project"\s*=\s*"releviz"': (
            "the default-admin Project request-tag guard"
        ),
        r'"aws:RequestTag/Environment"\s*=\s*"prod"': (
            "the default-admin Environment request-tag guard"
        ),
        r'"aws:RequestTag/Purpose"\s*=\s*"default-admin-bootstrap"': (
            "the default-admin Purpose request-tag guard"
        ),
        r'"ForAllValues:StringEquals"\s*=\s*\{[\s\S]{0,120}'
        r'"aws:TagKeys"\s*=\s*\[[\s\S]{0,120}"Project"'
        r'[\s\S]{0,80}"Environment"[\s\S]{0,80}"Purpose"': (
            "an exact default-admin request tag-key allowlist"
        ),
        r'"aws:ResourceTag/Project"\s*=\s*"releviz"': (
            "the default-admin cleanup Project tag guard"
        ),
        r'"aws:ResourceTag/Environment"\s*=\s*"prod"': (
            "the default-admin cleanup Environment tag guard"
        ),
        r'"aws:ResourceTag/Purpose"\s*=\s*"default-admin-bootstrap"': (
            "the default-admin cleanup Purpose tag guard"
        ),
        r"production_ecs_role_arns\s*=\s*\[[\s\S]{0,250}"
        r"releviz-prod-ecs-execution-role[\s\S]{0,150}"
        r"releviz-prod-ecs-task-role": "the two exact production ECS role ARNs",
        r'Sid\s*=\s*"PassExactProductionEcsRoles"[\s\S]{0,350}'
        r"Resource\s*=\s*local\.production_ecs_role_arns[\s\S]{0,250}"
        r'"iam:PassedToService"\s*=\s*"ecs-tasks\.amazonaws\.com"': (
            "exact ECS role passing limited to the ECS tasks service"
        ),
        r"production_eventbridge_role_arn\s*=\s*"
        r'"arn:aws:iam::\$\{data\.aws_caller_identity\.current\.account_id\}:'
        r'role/releviz-prod-eventbridge-reminders-role"': (
            "the exact production EventBridge role ARN"
        ),
        r'Sid\s*=\s*"PassExactProductionEventBridgeRole"[\s\S]{0,350}'
        r"Resource\s*=\s*local\.production_eventbridge_role_arn[\s\S]{0,250}"
        r'"iam:PassedToService"\s*=\s*"events\.amazonaws\.com"': (
            "exact EventBridge role passing limited to the EventBridge service"
        ),
    }.items():
        if not re.search(pattern, bootstrap_terraform):
            errors.append(f"bootstrap Terraform omits {description}")
    if re.search(r'resource\s+"aws_iam_openid_connect_provider"', bootstrap_terraform):
        errors.append("bootstrap Terraform must not manage the shared GitHub OIDC provider")

    return errors
