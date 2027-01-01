from .fixtures import BACKEND, FRONTEND, LAST_RELEASE, PREFLIGHT, SCOPE

ACTIONS_CASES = (
    # Shared preflight and scope actions.
    (
        PREFLIGHT,
        '[ "$TRIGGER_EVENT" = "workflow_dispatch" ] && [ "$CONFIRMATION" != "DEPLOY" ]',
        '[ "$CONFIRMATION" = "DEPLOY" ]',
        "release preflight omits the DEPLOY confirmation for manual releases",
    ),
    (
        PREFLIGHT,
        "role-duration-seconds: 3600",
        "role-duration-seconds: 43200",
        "release preflight omits short-lived release credentials",
    ),
    (
        PREFLIGHT,
        "aws-actions/configure-aws-credentials@v6.2.2",
        "aws-actions/configure-aws-credentials@v1",
        "release preflight omits OIDC credential exchange",
    ),
    (
        PREFLIGHT,
        "use_lockfile=true",
        "use_lockfile=false",
        "release preflight omits native Terraform state locking",
    ),
    # Environment separation: the frontend releases from
    # "AWS Amplify - Prod" under the frontend-only role; the backend
    # keeps "AWS ECS - Prod" and the production role.
    (
        FRONTEND,
        "    environment:\n      name: AWS Amplify - Prod",
        "    environment:\n      name: Staging",
        "frontend release omits the AWS Amplify - Prod environment gate",
    ),
    (
        FRONTEND,
        "    environment:\n      name: AWS Amplify - Prod",
        "    environment:\n      name: AWS ECS - Prod",
        "frontend release retains the backend environment",
    ),
    (
        FRONTEND,
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_FRONTEND_ROLE_ARN }}",
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_ROLE_ARN }}",
        "frontend release omits the frontend-only OIDC role from the "
        "AWS Amplify - Prod environment",
    ),
    (
        FRONTEND,
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_FRONTEND_ROLE_ARN }}",
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_ROLE_ARN }}",
        "frontend release retains the production role variable AWS_PROD_ROLE_ARN",
    ),
    (
        FRONTEND,
        "      AMPLIFY_APP_ID: ${{ vars.PROD_AMPLIFY_APP_ID }}",
        "      AMPLIFY_APP_ID: ${{ vars.PROD_AMPLIFY_APP_ID }}\n"
        "      TF_STATE_BUCKET: ${{ vars.PROD_TF_STATE_BUCKET }}",
        "frontend release retains the Terraform state bucket",
    ),
    (
        FRONTEND,
        "      AMPLIFY_APP_ID: ${{ vars.PROD_AMPLIFY_APP_ID }}",
        "      AMPLIFY_APP_ID: ${{ vars.PROD_AMPLIFY_APP_ID }}\n"
        "      DEFAULT_ADMIN_PASSWORD_SECRET_ARN: "
        "${{ vars.PROD_DEFAULT_ADMIN_PASSWORD_SECRET_ARN }}",
        "frontend release retains default-admin bootstrap inputs",
    ),
    (
        BACKEND,
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_ROLE_ARN }}",
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_FRONTEND_ROLE_ARN }}",
        "backend release omits the production OIDC role from the AWS ECS - Prod environment",
    ),
    (
        BACKEND,
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_ROLE_ARN }}",
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_FRONTEND_ROLE_ARN }}",
        "backend release retains the frontend-only role variable",
    ),
    (
        PREFLIGHT,
        'environment_name="AWS Amplify - Prod"',
        'environment_name="Staging"',
        "release preflight omits the AWS Amplify - Prod configuration contract for "
        "frontend releases",
    ),
    (
        PREFLIGHT,
        'environment_name="AWS ECS - Prod"',
        'environment_name="Production"',
        "release preflight omits the AWS ECS - Prod configuration contract for backend releases",
    ),
    (
        PREFLIGHT,
        'expected_role_name="releviz-production-frontend-github-deploy"',
        'expected_role_name="releviz-production-github-deploy"',
        "release preflight omits the reviewed frontend-only role name",
    ),
    (
        PREFLIGHT,
        ":assumed-role/${expected_role_name}/",
        ":assumed-role/",
        "release preflight omits assumed-identity verification per scope",
    ),
    (
        PREFLIGHT,
        "aws ecs list-clusters --max-items 1 >/dev/null 2>&1; then",
        "false; then",
        "release preflight omits a frontend least-privilege probe",
    ),
    (
        SCOPE,
        'base="$(scripts/ci/last-successful-release.sh "$RELEASE_SURFACE")"',
        'base="$DEPLOY_SHA"',
        "release scope omits the surface's last successful release as the diff base",
    ),
    (
        SCOPE,
        'echo "release=false"',
        'echo "release=true"',
        "release scope omits a skip when nothing changed",
    ),
    # The shared release history: a surface's own job must have
    # succeeded; a successful run in which it was skipped or a failed
    # run in which it succeeded are not the same thing.
    (
        LAST_RELEASE,
        '[ "$job_conclusion" = "success" ]',
        '[ -n "$job_conclusion" ]',
        "last-successful-release script omits a successful surface job, not a successful run",
    ),
    (
        LAST_RELEASE,
        "runs?branch=main&status=completed",
        "runs?branch=main&status=success",
        "last-successful-release script omits the orchestrated release history",
    ),
    (
        LAST_RELEASE,
        'workflow_success "release-${surface}.yml"',
        "true",
        "last-successful-release script omits the surface workflow's own dispatch history",
    ),
    (
        LAST_RELEASE,
        "workflow_success deploy-prod.yml",
        "true",
        "last-successful-release script omits the retired single workflow's last "
        "release as the initial base",
    ),
)
