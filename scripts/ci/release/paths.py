"""Repository inputs shared by workflow and infrastructure validation."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PRODUCTION_SETTINGS = ROOT / "src/api/config/settings/production.py"
BOOTSTRAP_TERRAFORM = ROOT / "infra/bootstrap/main.tf"
TERRAFORM_ENVIRONMENTS = {
    "production": ROOT / "infra/prod/main.tf",
}
# The production release is one orchestrating workflow (release.yml) that runs
# a no-credential scope job and then calls two surface workflows (backend,
# frontend) as reusable workflows side by side, so every release job reaches
# its protected environment in the same review and the reviewer approves the
# whole release once. Each surface's release job is gated by its own
# environment: "AWS ECS - Prod" (backend, which owns all production Terraform)
# or "AWS Amplify - Prod" (frontend), each with its own bootstrap-managed OIDC
# role. A surface workflow can also be dispatched alone. Two composite actions
# and one script are shared.
PRODUCTION_RELEASE_ORCHESTRATOR = ROOT / ".github/workflows/release.yml"
PRODUCTION_RELEASE_WORKFLOWS = {
    "backend": ROOT / ".github/workflows/release-backend.yml",
    "frontend": ROOT / ".github/workflows/release-frontend.yml",
}
RELEASE_PREFLIGHT_ACTION = ROOT / ".github/actions/release-preflight/action.yml"
RELEASE_SCOPE_ACTION = ROOT / ".github/actions/release-scope/action.yml"
LAST_RELEASE_SCRIPT = ROOT / "scripts/ci/last-successful-release.sh"
# The single 3,000-line release workflow was retired when releases were split,
# and the separate infrastructure release was later folded into the backend
# release; neither may come back beside the surface workflows.
RETIRED_RELEASE_WORKFLOWS = (
    ".github/workflows/deploy-prod.yml",
    ".github/workflows/deploy-prod.yml.disabled",
    ".github/workflows/release-infrastructure.yml",
)
PRODUCTION_AMPLIFY_CUSTOM_HEADERS = ROOT / "infra/prod/amplify-custom-headers.json"
AMPLIFY_DEPLOY_SCRIPT = ROOT / "scripts/deploy/amplify-static-deploy.sh"
BACKEND_ENTRYPOINT = ROOT / "src/api/docker-entrypoint.sh"
RETIRED_STAGING_PATHS = (
    ".github/workflows/deploy-staging.yml",
    ".github/workflows/retire-staging.yml",
    "infra/staging",
)


def production_release_paths(root: Path = ROOT) -> dict[str, Path]:
    """Return the release workflow and shared action files for a checkout."""

    paths = {
        scope: root / path.relative_to(ROOT) for scope, path in PRODUCTION_RELEASE_WORKFLOWS.items()
    }
    paths["orchestrator"] = root / PRODUCTION_RELEASE_ORCHESTRATOR.relative_to(ROOT)
    paths["preflight"] = root / RELEASE_PREFLIGHT_ACTION.relative_to(ROOT)
    paths["scope-action"] = root / RELEASE_SCOPE_ACTION.relative_to(ROOT)
    paths["last-release"] = root / LAST_RELEASE_SCRIPT.relative_to(ROOT)
    return paths
