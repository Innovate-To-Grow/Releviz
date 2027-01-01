from .fixtures import BACKEND, FRONTEND, ORCHESTRATOR, RELEASE_SHA, SURFACE_SHA

ORCHESTRATOR_CASES = (
    # The orchestrator: the only CI listener, credential-free scoping,
    # and surfaces released side by side under one review.
    (
        ORCHESTRATOR,
        "    branches: [main]\n  workflow_dispatch:",
        "    branches: [develop]\n  workflow_dispatch:",
        "production release omits automatic release requests from CI runs on main",
    ),
    (
        ORCHESTRATOR,
        "github.event.workflow_run.event == 'push' &&",
        "github.event.workflow_run.event == 'pull_request' &&",
        "production release omits an automatic-release guard for successful push CI "
        "runs on main from this repository",
    ),
    (
        ORCHESTRATOR,
        f"      DEPLOY_SHA: {RELEASE_SHA}",
        "      DEPLOY_SHA: ${{ github.sha }}",
        "production release omits the release commit as the deploy SHA",
    ),
    (
        ORCHESTRATOR,
        "          surface: frontend",
        "          surface: backend",
        "production release omits the no-credential frontend change scope",
    ),
    (
        ORCHESTRATOR,
        "    if: ${{ needs.scope.outputs.frontend == 'true' }}",
        "    if: ${{ always() }}",
        "production release omits a frontend surface job that depends only on the "
        "scope job, runs only when the frontend changed, and calls the "
        "frontend workflow with the release commit",
    ),
    (
        ORCHESTRATOR,
        f"      deploy-sha: {RELEASE_SHA}\n"
        "      trigger-event: ${{ github.event_name }}\n"
        "      confirmation: ${{ inputs.confirmation }}\n\n  frontend:",
        "      deploy-sha: ${{ github.sha }}\n"
        "      trigger-event: ${{ github.event_name }}\n"
        "      confirmation: ${{ inputs.confirmation }}\n\n  frontend:",
        "production release omits a backend surface job that depends only on the scope "
        "job, runs only when the backend changed, and calls the backend workflow with "
        "the release commit",
    ),
    # A surface that waits for another surface would only reach its
    # environment after the first finished and ask the reviewer again.
    (
        ORCHESTRATOR,
        "  frontend:\n    needs: scope\n",
        "  frontend:\n    needs: [scope, backend]\n",
        "production release retains a surface job that waits for another surface (it "
        "would ask for a second approval)",
    ),
    (
        ORCHESTRATOR,
        "    uses: ./.github/workflows/release-backend.yml\n",
        "    environment:\n      name: AWS ECS - Prod\n"
        "    uses: ./.github/workflows/release-backend.yml\n",
        "production release retains an environment gate of its own",
    ),
    (
        ORCHESTRATOR,
        "      - name: Checkout release commit with history\n",
        "      - run: aws sts get-caller-identity\n"
        "      - name: Checkout release commit with history\n",
        "production release retains cloud credentials",
    ),
    (
        ORCHESTRATOR,
        "cancel-in-progress: false",
        "cancel-in-progress: true",
        "production release omits non-cancelling release concurrency",
    ),
    # Every surface workflow: callable with the release commit, gated,
    # and never listening to CI on its own.
    (
        BACKEND,
        "        description: github.event_name of the calling run "
        "(workflow_run or workflow_dispatch)\n        required: true",
        "        description: github.event_name of the calling run "
        "(workflow_run or workflow_dispatch)\n        required: false",
        "backend release omits the reusable-workflow inputs the orchestrator passes",
    ),
    (
        FRONTEND,
        "  workflow_dispatch:\n    inputs:\n      confirmation:\n        description: Type DEPLOY",
        "  workflow_run:\n    workflows: [CI]\n  workflow_dispatch:\n    inputs:\n"
        "      confirmation:\n        description: Type DEPLOY",
        "frontend release retains its own CI trigger",
    ),
    (
        BACKEND,
        "    if: ${{ github.ref == 'refs/heads/main' }}",
        "    if: ${{ always() }}",
        "backend release omits a release job restricted to main",
    ),
    (
        BACKEND,
        "    if: ${{ github.ref == 'refs/heads/main' }}",
        "    needs: scope\n    if: ${{ github.ref == 'refs/heads/main' }}",
        "backend release retains a scope job of its own",
    ),
    (
        BACKEND,
        "    environment:\n      name: AWS ECS - Prod",
        "    environment:\n      name: Staging",
        "backend release omits the AWS ECS - Prod environment gate",
    ),
    (
        FRONTEND,
        f"DEPLOY_SHA: {SURFACE_SHA}",
        "DEPLOY_SHA: ${{ github.sha }}",
        "frontend release omits the orchestrator's release commit as the deploy SHA",
    ),
    (
        FRONTEND,
        "TRIGGER_EVENT: ${{ inputs.trigger-event || github.event_name }}",
        "TRIGGER_EVENT: ${{ github.event_name }}",
        "frontend release omits the calling run's trigger event for the shared preflight",
    ),
    (
        BACKEND,
        "AWS_ROLE_ARN: ${{ vars.AWS_PROD_ROLE_ARN }}",
        "AWS_ROLE_ARN: ${{ secrets.AWS_PROD_ROLE_ARN }}",
        "backend release retains GitHub secrets (production secrets live in AWS Secrets Manager)",
    ),
    (
        BACKEND,
        "        with:\n          scope: backend",
        "        with:\n          scope: frontend",
        "backend release omits the backend preflight scope",
    ),
    (
        BACKEND,
        "cancel-in-progress: false",
        "cancel-in-progress: true",
        "backend release omits non-cancelling release concurrency",
    ),
    (
        BACKEND,
        "      group: release-backend",
        "      group: release-frontend",
        "backend release omits its own release-job concurrency group",
    ),
)
