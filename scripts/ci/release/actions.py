"""Rules for the composite release actions and release history."""

from __future__ import annotations

RELEASE_PREFLIGHT_RULES = {
    (
        r"\[\s*\"\$TRIGGER_EVENT\"\s*=\s*\"workflow_dispatch\"\s*\]\s*&&\s*"
        r"\[\s*\"\$CONFIRMATION\"\s*!=\s*\"DEPLOY\"\s*\]"
    ): "the DEPLOY confirmation for manual releases",
    r"\^\[0-9a-f\]\{40\}\$": "an immutable release SHA requirement",
    r"git rev-parse HEAD": "exact checked-out release verification",
    r"CI Result": "successful CI enforcement",
    r'environment_name="AWS ECS - Prod"': (
        "the AWS ECS - Prod configuration contract for backend releases"
    ),
    r'environment_name="AWS Amplify - Prod"': (
        "the AWS Amplify - Prod configuration contract for frontend releases"
    ),
    r"Missing required \$\{environment_name\} environment variable": (
        "required configuration checks"
    ),
    r'expected_role_name="releviz-production-github-deploy"': "the reviewed production role name",
    r'expected_role_name="releviz-production-frontend-github-deploy"': (
        "the reviewed frontend-only role name"
    ),
    r"role/\$\{expected_role_name\}\$": "an exact role ARN contract per scope",
    r":assumed-role/\$\{expected_role_name\}/": "assumed-identity verification per scope",
    r"aws ecs list-clusters --max-items 1 >/dev/null 2>&1; then": (
        "a frontend least-privilege probe"
    ),
    r'DEFAULT_ADMIN_EMAIL"\s*!=\s*"admin@releviz\.com"': (
        "an exact production default-admin identity guard"
    ),
    r"secret:releviz/prod/default-admin-password-\[A-Za-z0-9\]\{6\}\$": (
        "an exact default-admin secret ARN guard"
    ),
    r"\[\$django, \$field, \$metrics, \$admin\]": (
        "a four-way production application-secret uniqueness guard"
    ),
    r'API_DOMAIN"\s*!=\s*"api\.releviz\.com"': "the reviewed API hostname guard",
    r"aws-actions/configure-aws-credentials@v6\.2\.2": "OIDC credential exchange",
    r"role-to-assume:\s*\$\{\{\s*env\.AWS_ROLE_ARN\s*\}\}": "the environment-scoped production role",
    r"role-duration-seconds:\s*3600": "short-lived release credentials",
    r"aws sts get-caller-identity": "deployment identity verification",
    r"secretsmanager describe-secret": "default-admin password secret metadata verification",
    r'"releviz/prod/default-admin-password"': "an exact default-admin Secrets Manager name guard",
    r"kms describe-key --key-id alias/aws/rds": "managed RDS encryption verification",
    r"aws amplify get-app": "Amplify app verification",
    r"get-bucket-versioning": "versioned Terraform state",
    r"get-bucket-encryption": "encrypted Terraform state",
    r"get-public-access-block": "private Terraform state",
    r"terraform_version:\s*1\.15\.8": "the pinned Terraform release",
    r"terraform_wrapper:\s*false": "raw Terraform output and exit semantics",
    r"key=prod/terraform\.tfstate": "the production state key",
    r"use_lockfile=true": "native Terraform state locking",
    r"aws_amplify_domain_association\.frontend\\\[0\\\]": "the completed Amplify domain in state",
    r"aws_route53_record\.api": "the API subdomain record in state",
    r"aws_lb_listener_rule\.backend\\\[0\\\]": "no legacy API compatibility rule in state",
}

RELEASE_SCOPE_RULES = {
    r"\^\[0-9a-f\]\{40\}\$": "an immutable release SHA requirement",
    r'if \[ "\$TRIGGER_EVENT" = "workflow_dispatch" \]': "unconditional manual releases",
    r'base="\$\(scripts/ci/last-successful-release\.sh "\$RELEASE_SURFACE"\)"': (
        "the surface's last successful release as the diff base"
    ),
    r"git cat-file -e": "a rewritten-history fallback",
    r'git diff --name-only "\$base" "\$RELEASE_SHA" --': "a path-scoped change comparison",
    r'echo "release=false"': "a skip when nothing changed",
}

# The shared answer to "what did this surface last release?": the newest
# orchestrated run in which the surface's own job succeeded (never the run as
# a whole), or a newer lone dispatch of the surface workflow, falling back to
# the retired single workflow before a surface has released once.
LAST_RELEASE_SCRIPT_RULES = {
    r"set -euo pipefail": "strict shell settings",
    r"backend \| frontend\) ;;": "the two release surfaces",
    r"workflows/release\.yml/runs\?branch=main&status=completed": (
        "the orchestrated release history"
    ),
    r'select\(\.event == "workflow_run" or \.event == "workflow_dispatch"\)': (
        "orchestrated runs limited to release events"
    ),
    r"actions/runs/\$\{run_id\}/jobs": "the surface job of each orchestrated run",
    r'startswith\(\\"\$\{surface\} / \\"\)': "the surface's own job by name",
    r'\[ "\$job_conclusion" = "success" \]': "a successful surface job, not a successful run",
    r"workflows/\$1/runs\?branch=main&status=success&per_page=1": (
        "the last successful run of a whole workflow"
    ),
    r'workflow_success "release-\$\{surface\}\.yml"': "the surface workflow's own dispatch history",
    r"sort \| tail -n 1": "the newest of the orchestrated and lone histories",
    r"workflow_success deploy-prod\.yml": (
        "the retired single workflow's last release as the initial base"
    ),
    r"\^\[0-9a-f\]\{40\}\$": "an immutable release SHA result",
}
