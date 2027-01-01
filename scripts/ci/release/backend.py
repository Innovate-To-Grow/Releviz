"""Backend workflow rules for ECS and the saved Terraform plan."""

from __future__ import annotations

from scripts.ci.release.common import SURFACE_RELEASE_SHA_EXPRESSION_RE

# Backend releases run from the "AWS ECS - Prod" environment under the
# production role, which owns Terraform state, ECS, and the application
# secrets' metadata.
ECS_ENVIRONMENT_RULES = {
    r"environment:\s*\n\s*name:\s*AWS ECS - Prod": "the AWS ECS - Prod environment gate",
    r"AWS_ROLE_ARN:\s*\$\{\{\s*vars\.AWS_PROD_ROLE_ARN\s*\}\}": (
        "the production OIDC role from the AWS ECS - Prod environment"
    ),
    (
        r"TF_VAR_default_admin_email:\s*\$\{\{\s*"
        r"vars\.PROD_DEFAULT_ADMIN_EMAIL\s*\|\|\s*'admin@releviz\.com'\s*\}\}|"
        r"DEFAULT_ADMIN_EMAIL:\s*\$\{\{\s*"
        r"vars\.PROD_DEFAULT_ADMIN_EMAIL\s*\|\|\s*'admin@releviz\.com'\s*\}\}"
    ): "the reviewed production default-admin email input",
}

TERRAFORM_STEADY_STATE_RULES = {
    r'TF_VAR_enable_amplify_domain:\s*"true"': "the completed Amplify domain association",
    r'TF_VAR_enable_legacy_api_compatibility:\s*"false"': "the completed API-subdomain topology",
    r"-lock-timeout=15m": "a bounded wait for the remote state lock",
    r"apply -input=false -auto-approve [a-z]+-release\.tfplan": "an exact saved-plan apply",
    r"show -json [a-z]+-release\.tfplan": "a machine-readable plan review",
    r'\.change\.actions == \["delete"\]': "a no-destroy plan guard",
    r"aws ecs wait services-stable": "ECS service stabilization",
    r"for role in backend result_worker email_worker frontend": (
        "verification of the backend, both durable workers, and the fallback frontend"
    ),
    r'"\$\{role\}_task_definition_arn"': "Terraform-selected ECS task definitions",
    r"\.services\[0\]\.taskDefinition\s*==\s*\$expected": ("ECS service task-definition identity"),
    r"EcsParameters\.TaskDefinitionArn\s*==\s*\$expected": (
        "the reminder schedule pinned to the released backend task definition"
    ),
    r"describe-target-health": "ALB target health verification",
    r"for path in /health/live /health /admin/": "API health smoke",
    r"Access-Control-Request-Method: PUT": "a credentialed CORS preflight smoke",
}

BACKEND_RULES = {
    **ECS_ENVIRONMENT_RULES,
    **TERRAFORM_STEADY_STATE_RULES,
    r"TF_VAR_backend_image_tag:\s*" + SURFACE_RELEASE_SHA_EXPRESSION_RE: (
        "the release commit as the backend image tag"
    ),
    r"--image-tag-mutability IMMUTABLE": "an immutable ECR repository",
    r"scanOnPush=true": "ECR image scanning",
    r"describe-images[\s\S]{0,120}imageTag=\$\{DEPLOY_SHA\}": ("an existing-image short circuit"),
    r'docker build --pull --tag "\$image_uri" \./src/api': "the backend image build",
    r'released="\$\(scripts/ci/last-successful-release\.sh frontend\)"': (
        "the fallback frontend held at the latest successful frontend release"
    ),
    r"TF_VAR_frontend_image_tag:\s*\$\{\{\s*steps\.frontend_tag\.outputs\.sha\s*\}\}": (
        "the resolved fallback frontend tag in the plan"
    ),
    r"aws amplify update-app[\s\S]{0,120}--custom-headers": (
        "installation of the reviewed Amplify security headers"
    ),
    r'grep -Fq "https://\$\{API_DOMAIN\}" <<<"\$live_headers"': (
        "verification of the retained API connect-src policy"
    ),
    r"-out=backend-release\.tfplan": "a saved backend plan",
    r'startswith\("aws_amplify_branch\."\)': "untouched Amplify branches",
    r'startswith\("aws_amplify_domain_association\."\)': "an untouched Amplify domain",
    r"del\(\.custom_rule\)": "Amplify app changes limited to redirect rules",
    r"requires an administrator-run, reviewed apply": (
        "a redirect of destructive changes to an administrator"
    ),
    r"## Backend plan": "a plan summary for the reviewer",
    (
        r'for service in \\\s*\n\s*"\$\{\{ steps\.terraform\.outputs\.backend_service \}\}" \\\s*\n'
        r'\s*"\$\{\{ steps\.terraform\.outputs\.frontend_service \}\}"'
    ): "ALB target health for the backend and the fallback frontend",
    r"strict-transport-security: max-age=31536000; includeSubDomains": "HSTS verification",
    r"connect-src 'self' https://\$\{API_DOMAIN\}": "CSP connect-src verification",
    r"jq -r '\.static_routes\[\]' src/web/amplify-routes\.json": "static route smoke",
    r"https://\$\{PROD_DOMAIN\}/releviz-smoke-missing-\$\{DEPLOY_SHA\}/\?missing_check=": (
        "canonical unknown-path 404 smoke"
    ),
    r'grep -Fq "Page not found"': "the exported Next 404 document in unknown-path smoke",
    (r'"recompute_event_results","--watch","--poll-interval=1"'): "the exact result-worker command",
    (
        r'"dispatch_email_jobs","--watch","--limit=1000","--concurrency=10",'
        r'"--rate-limit=10","--poll-interval=1"'
    ): "the exact email-worker command",
    r"stopTimeout == 120": "graceful worker shutdown",
    r"healthCheck\.retries == 3": "worker container health checks",
    r'"DJANGO_MIGRATE_ON_START" and \.value == "1"': "worker-owned locked migrations",
    r"Ensure production default administrator through one-off ECS task": (
        "the dedicated default-admin one-off task"
    ),
    r'\["python", "manage\.py", "ensure_default_admin", "--yes", "--create-only"\]': (
        "a create-only default-admin command"
    ),
    r'\(\.taskDefinition\.taskRoleArn // ""\) == ""': "a default-admin task without a task role",
    r'"DJANGO_SUPERUSER_PASSWORD"\s*\n\s*and \.valueFrom == \$password_secret': (
        "the default-admin JSON password-key selector"
    ),
    r"\$\{TF_VAR_default_admin_password_secret_arn\}:password::": (
        "the default-admin password secret field"
    ),
    r"\.name != \"DJANGO_SUPERUSER_PASSWORD\"": (
        "a backend service without administrator bootstrap inputs"
    ),
    r'--started-by "\$started_by"': "a unique default-admin started-by token",
    r"key=Purpose,value=default-admin-bootstrap": "tagged default-admin tasks",
    r"timeout --signal=TERM 900s": "a bounded default-admin wait",
    r'\.stopCode == "EssentialContainerExited"': "stopped-task verification",
    r"\.exitCode == 0": "successful container exit verification",
    r"Clean up an interrupted default-administrator task": (
        "compensating cleanup of interrupted default-admin tasks"
    ),
    r"aws ecs stop-task": "a compensating stop of interrupted default-admin tasks",
    r"timeout --signal=TERM 180s": "bounded verification of compensating cleanup",
    r"for path in /api/health /api/health/live": "retired legacy route verification",
    r'\[ "\$status" != "404" \]': "retired routes returning 404",
}

# The backend release must keep its steps in this order.
BACKEND_RELEASE_ORDER = (
    "Release preflight",
    "Install reviewed Amplify security headers",
    "Build and push immutable backend image",
    "Resolve the ECS fallback frontend image for this plan",
    "Plan the backend release",
    "Guard the backend release plan",
    "Apply the exact backend release plan",
    "Wait for backend, workers, and fallback frontend ECS services",
    "Verify ECS services use Terraform-selected task definitions",
    "Verify the backend release identity and worker contract",
    "Verify ALB target health",
    "Run production smoke tests",
    "Ensure production default administrator through one-off ECS task",
    "Clean up an interrupted default-administrator task",
)
