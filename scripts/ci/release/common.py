"""Shared commit selection and rules for both production environments."""

from __future__ import annotations

# The release commit: the CI run's head commit for automatic (workflow_run)
# releases, the selected main commit for manual dispatch. github.sha alone is
# the default-branch tip at trigger time, which can already be a newer commit.
# The orchestrator resolves it once and hands it to each surface workflow as
# the deploy-sha input; a surface dispatched alone releases the selected
# main commit.
RELEASE_SHA_EXPRESSION_RE = (
    r"\$\{\{\s*github\.event_name\s*==\s*'workflow_run'\s*&&\s*"
    r"github\.event\.workflow_run\.head_sha\s*\|\|\s*github\.sha\s*\}\}"
)
SURFACE_RELEASE_SHA_EXPRESSION_RE = r"\$\{\{\s*inputs\.deploy-sha\s*\|\|\s*github\.sha\s*\}\}"

# Invariants every surface workflow must keep: callable from the orchestrator
# with the release commit, dispatchable alone, and gated on its environment.
COMMON_RELEASE_WORKFLOW_RULES = {
    (
        r"workflow_call:\s*\n\s*inputs:\s*\n\s*deploy-sha:[\s\S]{0,200}required:\s*true"
        r"[\s\S]{0,200}trigger-event:[\s\S]{0,200}required:\s*true[\s\S]{0,300}confirmation:"
    ): "the reusable-workflow inputs the orchestrator passes",
    r"workflow_dispatch:": "manual dispatch",
    r"description: Type DEPLOY to release": "the DEPLOY confirmation input",
    r"actions:\s*read": "GitHub Actions artifact read permission",
    r"id-token:\s*write": "OIDC permission",
    r"cancel-in-progress:\s*false": "non-cancelling release concurrency",
    r"if:\s*\$\{\{\s*github\.ref\s*==\s*'refs/heads/main'\s*\}\}": (
        "a release job restricted to main"
    ),
    r"TRIGGER_EVENT:\s*\$\{\{\s*inputs\.trigger-event\s*\|\|\s*github\.event_name\s*\}\}": (
        "the calling run's trigger event for the shared preflight"
    ),
    r"CONFIRMATION:\s*\$\{\{\s*inputs\.confirmation\s*\}\}": (
        "the manual confirmation for the shared preflight"
    ),
    r"DEPLOY_SHA:\s*" + SURFACE_RELEASE_SHA_EXPRESSION_RE: (
        "the orchestrator's release commit as the deploy SHA"
    ),
    r"ref:\s*\$\{\{\s*env\.DEPLOY_SHA\s*\}\}": "checkout of the exact release commit",
    r"uses:\s*\./\.github/actions/release-preflight": "the shared release preflight",
    r"if:\s*\$\{\{\s*always\(\)\s*\}\}[\s\S]{0,900}GITHUB_STEP_SUMMARY": (
        "an always-written release summary"
    ),
}

# Text no surface workflow may contain: CI listening and change scoping belong
# to the orchestrator, so a surface can never release outside its review.
FORBIDDEN_SURFACE_WORKFLOW_RULES = {
    r"\n\s*workflow_run:": "its own CI trigger",
    r"release-scope": "its own change scope",
    r"needs:\s*scope": "a scope job of its own",
    r"github\.event\.workflow_run": "the CI run payload (the orchestrator resolves the release commit)",
}

# Text a release workflow may not contain because it belongs to the other
# environment.
SCOPED_FORBIDDEN_RELEASE_WORKFLOW_RULES = {
    "backend": {
        r"AWS Amplify - Prod": "the frontend environment",
        r"AWS_PROD_FRONTEND_ROLE_ARN": "the frontend-only role variable",
    },
    "frontend": {
        r"AWS ECS - Prod": "the backend environment",
        r"AWS_PROD_ROLE_ARN": "the production role variable AWS_PROD_ROLE_ARN",
        r"PROD_TF_STATE_BUCKET": "the Terraform state bucket",
        r"PROD_DJANGO_SECRET_KEY_ARN|PROD_DJANGO_FIELD_ENCRYPTION_KEY_ARN": (
            "application secret ARNs"
        ),
        r"PROD_METRICS_BEARER_TOKEN_ARN|PROD_SENTRY_DSN_SECRET_ARN": "monitoring secret ARNs",
        r"PROD_DEFAULT_ADMIN_EMAIL|PROD_DEFAULT_ADMIN_PASSWORD_SECRET_ARN": (
            "default-admin bootstrap inputs"
        ),
        r"PROD_ALARM_ACTION_ARNS_JSON": "alarm actions",
        r"TF_VAR_": "Terraform inputs",
    },
}

# Text no release workflow may contain.
FORBIDDEN_RELEASE_WORKFLOW_RULES = {
    r"\$\{\{\s*secrets\.": "GitHub secrets (production secrets live in AWS Secrets Manager)",
    r"TF_VAR_manage_dns": "legacy DNS-disable cutover flow",
    r"restrict_origin_to_cloudfront|trust_cloudfront_proxy_chain": (
        "retired CloudFront origin inputs"
    ),
    r"start-job\s+--job-type\s+RETRY": "unsupported Amplify StartJob retry rollback",
    r"aws-access-key-id|aws-secret-access-key": "static AWS keys",
}
