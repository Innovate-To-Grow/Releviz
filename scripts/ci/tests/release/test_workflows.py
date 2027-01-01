import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.ci.validate_deployment_contract import (
    production_cd_errors,
    production_release_paths,
)

from .actions_cases import ACTIONS_CASES
from .backend_cases import BACKEND_CASES
from .fixtures import ReleaseFixture
from .frontend_cases import FRONTEND_CASES
from .orchestrator_cases import ORCHESTRATOR_CASES


class ProductionReleaseWorkflowTests(ReleaseFixture):
    """The orchestrated production release keeps its reviewed safety invariants."""

    def test_live_not_found_detection_preserves_rewrites_and_checks_legacy_redirects(self):
        repository = Path(__file__).resolve().parents[4]
        source = (repository / ".github/workflows/release-frontend.yml").read_text()
        query_line = next(line for line in source.splitlines() if "jq -r 'any(.[]?;" in line)
        query = query_line.split("jq -r '", 1)[1].rsplit("'", 1)[0]
        for status, target, expected in (
            ("404-200", "/404.html", "true"),
            ("404", "/404.html", "true"),
            ("200", "/404.html", "false"),
            ("404-200", "/index.html", "false"),
        ):
            with self.subTest(status=status, target=target):
                result = subprocess.run(
                    ["jq", "-r", query],
                    input=json.dumps([{"source": "/<*>", "target": target, "status": status}]),
                    capture_output=True,
                    text=True,
                    check=True,
                )
                self.assertEqual(result.stdout.strip(), expected)

    def test_repository_release_workflows_satisfy_contract(self):
        paths = production_release_paths()
        self.assertEqual(
            sorted(paths),
            [
                "backend",
                "frontend",
                "last-release",
                "orchestrator",
                "preflight",
                "scope-action",
            ],
        )
        for path in paths.values():
            self.assertTrue(path.exists(), path)
        self.assertEqual(production_cd_errors(), [])

    def test_missing_release_files_are_reported(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            errors = production_cd_errors(root)
            self.assertIn("production release workflow is missing", errors)
            self.assertIn("backend release workflow is missing", errors)
            self.assertIn("frontend release workflow is missing", errors)
            self.assertIn("release preflight action is missing", errors)
            self.assertIn("release scope action is missing", errors)
            self.assertIn("last-successful-release script is missing", errors)

    def test_retired_single_release_workflow_is_rejected(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.copy_release_files(root)
            self.assertEqual(production_cd_errors(root), [])
            (root / ".github/workflows/deploy-prod.yml").write_text(
                "on:\n  workflow_dispatch:\n", encoding="utf-8"
            )
            self.assertIn(
                "retired release workflow remains: .github/workflows/deploy-prod.yml",
                production_cd_errors(root),
            )

    def test_retired_infrastructure_release_workflow_is_rejected(self):
        # Infrastructure is released by the backend workflow; a separate
        # infrastructure workflow would apply Terraform outside that contract.
        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.copy_release_files(root)
            (root / ".github/workflows/release-infrastructure.yml").write_text(
                "on:\n  workflow_dispatch:\n", encoding="utf-8"
            )
            self.assertIn(
                "retired release workflow remains: .github/workflows/release-infrastructure.yml",
                production_cd_errors(root),
            )

    def test_release_invariants_are_detected_when_removed(self):
        self.maxDiff = None
        mutations = (*ORCHESTRATOR_CASES, *BACKEND_CASES, *FRONTEND_CASES, *ACTIONS_CASES)
        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.copy_release_files(root)
            originals = {
                relative: (root / relative).read_text(encoding="utf-8")
                for relative in self.RELEASE_FILES
            }
            self.assertEqual(production_cd_errors(root), [])
            for relative, needle, replacement, expected_error in mutations:
                with self.subTest(expected_error=expected_error):
                    self.assertIn(needle, originals[relative], relative)
                    (root / relative).write_text(
                        originals[relative].replace(needle, replacement),
                        encoding="utf-8",
                    )
                    self.assertIn(expected_error, production_cd_errors(root))
                    (root / relative).write_text(originals[relative], encoding="utf-8")

    def test_release_step_order_is_enforced(self):
        frontend = ".github/workflows/release-frontend.yml"
        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.copy_release_files(root)
            source = (root / frontend).read_text(encoding="utf-8")
            candidate = "      - name: Deploy candidate Amplify branch"
            production = "      - name: Deploy production Amplify branch"
            swapped = (
                source.replace(candidate, "@@candidate@@", 1)
                .replace(production, candidate, 1)
                .replace("@@candidate@@", production, 1)
            )
            (root / frontend).write_text(swapped, encoding="utf-8")
            self.assertIn(
                "frontend release runs its release steps out of the reviewed order",
                production_cd_errors(root),
            )

    def test_release_scope_action_stays_credential_free(self):
        scope = ".github/actions/release-scope/action.yml"
        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.copy_release_files(root)
            source = (root / scope).read_text(encoding="utf-8")
            (root / scope).write_text(
                source + "\n    - run: aws sts get-caller-identity\n      shell: bash\n",
                encoding="utf-8",
            )
            self.assertIn(
                "release scope must not use cloud credentials",
                production_cd_errors(root),
            )
