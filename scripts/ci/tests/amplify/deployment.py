"""Run the deployment CLI against a temporary artifact and local provider stubs."""

import os
import subprocess
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

HELPER = Path(__file__).resolve().parents[4] / "scripts/deploy/amplify-static-deploy.sh"
AWS_STUB = """#!/usr/bin/env bash
set -euo pipefail
echo "$*" >>"$FAKE_AWS_LOG"
if [[ "$*" == "amplify create-deployment"* ]]; then
  printf '{"jobId":"%s","zipUploadUrl":"https://upload.invalid/presigned"}\\n' "$FAKE_JOB_ID"
  exit 0
fi
"""


class DeploymentFixture(TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.bin = root / "bin"
        self.bin.mkdir()
        self.aws_log = root / "aws.log"
        self.curl_log = root / "curl.log"
        self.output = root / "github-output"
        self.archive = root / "frontend.zip"
        with zipfile.ZipFile(self.archive, "w") as bundle:
            bundle.writestr("index.html", "<!doctype html>")
        self.environment = {
            **os.environ,
            "PATH": f"{self.bin}:{os.environ['PATH']}",
            "FAKE_AWS_LOG": str(self.aws_log),
            "FAKE_CURL_LOG": str(self.curl_log),
            "FAKE_STOPPED": str(root / "stopped"),
            "FAKE_STATUS_COUNT": str(root / "status-count"),
            "FAKE_STOP_COUNT": str(root / "stop-count"),
            "GITHUB_OUTPUT": str(self.output),
        }

    def write_stub(self, name, contents):
        path = self.bin / name
        path.write_text(contents, encoding="utf-8")
        path.chmod(0o755)

    def deploy(
        self,
        *,
        job_id="unexpected",
        aws="exit 1",
        branch="main",
        curl_exit=0,
        real_sleep=False,
        **overrides,
    ):
        self.write_stub("aws", AWS_STUB + aws)
        self.write_stub(
            "curl",
            f'#!/usr/bin/env bash\necho "$*" >>"$FAKE_CURL_LOG"\nexit {curl_exit}\n',
        )
        if not real_sleep:
            self.write_stub("sleep", "#!/usr/bin/env bash\nexit 0\n")
        return subprocess.run(
            [str(HELPER), "dexample123", branch, str(self.archive)],
            check=False,
            capture_output=True,
            env={**self.environment, "FAKE_JOB_ID": job_id, **overrides},
            text=True,
            timeout=20,
        )
