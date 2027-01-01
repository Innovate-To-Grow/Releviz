from .fixtures import BACKEND, RELEASE_SHA, SURFACE_SHA

BACKEND_CASES = (
    # Backend: immutable images, the guarded Terraform plan for all of
    # production, workers, default admin.
    (
        BACKEND,
        f"TF_VAR_backend_image_tag: {SURFACE_SHA}",
        "TF_VAR_backend_image_tag: latest",
        "backend release omits the release commit as the backend image tag",
    ),
    (
        BACKEND,
        'released="$(scripts/ci/last-successful-release.sh frontend)"',
        'released="$DEPLOY_SHA"',
        "backend release omits the fallback frontend held at the latest successful "
        "frontend release",
    ),
    (
        BACKEND,
        "--image-tag-mutability IMMUTABLE",
        "--image-tag-mutability MUTABLE",
        "backend release omits an immutable ECR repository",
    ),
    (
        BACKEND,
        "-lock-timeout=15m",
        "-lock=false",
        "backend release omits a bounded wait for the remote state lock",
    ),
    (
        BACKEND,
        '.change.actions == ["delete"]\n',
        "false\n",
        "backend release omits a no-destroy plan guard",
    ),
    (
        BACKEND,
        "apply -input=false -auto-approve backend-release.tfplan",
        "apply -input=false -auto-approve",
        "backend release omits an exact saved-plan apply",
    ),
    (
        BACKEND,
        '"dispatch_email_jobs","--watch","--limit=1000","--concurrency=10",'
        '"--rate-limit=10","--poll-interval=1"',
        '"dispatch_email_jobs","--watch"',
        "backend release omits the exact email-worker command",
    ),
    (
        BACKEND,
        '["python", "manage.py", "ensure_default_admin", "--yes", "--create-only"]',
        '["python", "manage.py", "ensure_default_admin", "--yes"]',
        "backend release omits a create-only default-admin command",
    ),
    (
        BACKEND,
        "timeout --signal=TERM 900s",
        "timeout --signal=TERM 0s",
        "backend release omits a bounded default-admin wait",
    ),
    (
        BACKEND,
        "Clean up an interrupted default-administrator task",
        "Tidy up",
        "backend release omits compensating cleanup of interrupted default-admin tasks",
    ),
    (
        BACKEND,
        'if [ "$status" != "404" ]; then',
        'if [ "$status" != "200" ]; then',
        "backend release omits retired routes returning 404",
    ),
    (
        BACKEND,
        "TF_VAR_frontend_image_tag: ${{ steps.frontend_tag.outputs.sha }}",
        f"TF_VAR_frontend_image_tag: {RELEASE_SHA}",
        "backend release omits the resolved fallback frontend tag in the plan",
    ),
    (
        BACKEND,
        'or (.address | startswith("aws_amplify_domain_association."))',
        "or false",
        "backend release omits an untouched Amplify domain",
    ),
    (
        BACKEND,
        "del(.custom_rule)",
        "del(.tags)",
        "backend release omits Amplify app changes limited to redirect rules",
    ),
    (
        BACKEND,
        "aws amplify update-app",
        "aws amplify get-app",
        "backend release omits installation of the reviewed Amplify security headers",
    ),
    (
        BACKEND,
        '            "${{ steps.terraform.outputs.backend_service }}" \\\n'
        '            "${{ steps.terraform.outputs.frontend_service }}"; do',
        '            "${{ steps.terraform.outputs.backend_service }}"; do',
        "backend release omits ALB target health for the backend and the fallback frontend",
    ),
    (
        BACKEND,
        "jq -r '.static_routes[]' src/web/amplify-routes.json",
        "jq -r '.static_routes[0]' src/web/amplify-routes.json",
        "backend release omits static route smoke",
    ),
)
