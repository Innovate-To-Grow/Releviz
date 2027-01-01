from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from scripts.ci.validate_deployment_contract import (
    amplify_deploy_script_errors,
)


class DeploymentScriptContractTests(TestCase):
    def test_amplify_deploy_script_contract(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            script = root / "scripts/deploy/amplify-static-deploy.sh"
            script.parent.mkdir(parents=True)
            script.write_text(
                """
aws amplify create-deployment
helper_started_seconds=$SECONDS
AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS=10
AMPLIFY_UPLOAD_MAX_TIME_SECONDS=300
AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS=300
deadline=$((helper_started_seconds + timeout_seconds))
echo "Amplify upload maximum and retry time must fit within the overall timeout"
curl --connect-timeout 10 --max-time 300 --retry-max-time 300 --upload-file artifact.zip
aws amplify start-deployment
aws amplify get-job
aws amplify stop-job
stop_attempts="${AMPLIFY_STOP_ATTEMPTS:-5}"
cancel_polls_per_attempt="${AMPLIFY_CANCEL_POLLS_PER_ATTEMPT:-12}"
cancel_poll_seconds="${AMPLIFY_CANCEL_POLL_SECONDS:-5}"
AMPLIFY_CANCELLATION_UNCONFIRMED_EXIT_CODE=75
echo "$GITHUB_OUTPUT terminal_confirmed cancellation_confirmed"
echo "Do not start a retry or rollback job"
trap 'exit 130' INT
trap 'exit 143' TERM
case "$status" in
  SUCCEED) exit 0 ;;
  FAILED | CANCELLED) exit 1 ;;
esac
echo "Timed out waiting"
""",
                encoding="utf-8",
            )
            self.assertEqual(amplify_deploy_script_errors(root), [])

            bounded_helper = script.read_text(encoding="utf-8")
            script.write_text(
                bounded_helper.replace(
                    'cancel_poll_seconds="${AMPLIFY_CANCEL_POLL_SECONDS:-5}"',
                    'cancel_poll_seconds="${AMPLIFY_CANCEL_POLL_SECONDS:-10}"',
                    1,
                ),
                encoding="utf-8",
            )
            self.assertIn(
                "manual Amplify deployment helper omits five-second cancellation polling",
                amplify_deploy_script_errors(root),
            )

            script.write_text("#!/usr/bin/env bash\n", encoding="utf-8")
            self.assertIn(
                "manual Amplify deployment helper omits create-deployment call",
                amplify_deploy_script_errors(root),
            )
