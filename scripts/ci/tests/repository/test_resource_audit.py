from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from .surface import load_audit


class ResourceAuditTests(TestCase):
    def setUp(self):
        self.audit = load_audit()
        self.audit.ROOT = Path(self.enterContext(TemporaryDirectory()))

    def test_moves_check_the_current_copy_once(self):
        root = self.audit.ROOT
        (root / "docs").mkdir()
        (root / "docs/new name.md").touch()
        (root / "agents").mkdir()
        (root / "agents/AGENTS.md").touch()
        listing = "old.md\0docs/new name.md\0docs/new name.md\0agents/AGENTS.md\0"
        with patch.object(self.audit.subprocess, "check_output", return_value=listing) as git:
            self.assertEqual(self.audit.tracked_files(), ["docs/new name.md"])
        command = git.call_args.args[0]
        for flag in ("--cached", "--others", "--exclude-standard", "-z"):
            self.assertIn(flag, command)

    def test_manifest_includes_each_asset_group(self):
        files = [
            "src/web/theme.scss",
            "src/api/login.html",
            "docs/guide.md",
            "infra/prod/tests/routing.tftest.hcl",
        ]
        manifests = [name for name in self.audit.REFERENCE_FILES if name.startswith("src/e2e/")]
        self.assertEqual(len(manifests), len(files))
        for name, asset in zip(manifests, files, strict=True):
            path = self.audit.ROOT / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(f'"{asset}"', encoding="utf-8")
        with patch.object(self.audit, "tracked_files", return_value=files):
            self.assertEqual(self.audit.main(), 0)
            files.extend(["src/web/missing.scss", "infra/prod/tests/cloud.tfmock.hcl"])
            with redirect_stderr(StringIO()) as errors:
                self.assertEqual(self.audit.main(), 1)
            self.assertIn("src/web/missing.scss", errors.getvalue())
            self.assertIn("infra/prod/tests/cloud.tfmock.hcl", errors.getvalue())
            self.assertNotIn("src/web/theme.scss", errors.getvalue())

    def test_reports_and_compiled_assets_stay_outside_the_manifest(self):
        for artifact in ("src/web/.next/page.css", "playwright-report/index.html"):
            self.assertFalse(self.audit.should_audit(artifact))
