from pathlib import Path
from unittest import TestCase

ORCHESTRATOR = ".github/workflows/release.yml"
BACKEND = ".github/workflows/release-backend.yml"
FRONTEND = ".github/workflows/release-frontend.yml"
PREFLIGHT = ".github/actions/release-preflight/action.yml"
SCOPE = ".github/actions/release-scope/action.yml"
LAST_RELEASE = "scripts/ci/last-successful-release.sh"
RELEASE_SHA = (
    "${{ github.event_name == 'workflow_run' && github.event.workflow_run.head_sha || github.sha }}"
)
SURFACE_SHA = "${{ inputs.deploy-sha || github.sha }}"


class ReleaseFixture(TestCase):
    RELEASE_FILES = (ORCHESTRATOR, BACKEND, FRONTEND, PREFLIGHT, SCOPE, LAST_RELEASE)

    def copy_release_files(self, root: Path) -> None:
        repository = Path(__file__).resolve().parents[4]
        for relative in self.RELEASE_FILES:
            target = root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text((repository / relative).read_text(encoding="utf-8"), encoding="utf-8")
