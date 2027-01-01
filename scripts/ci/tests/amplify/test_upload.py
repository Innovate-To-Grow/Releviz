from .deployment import DeploymentFixture


class AmplifyUploadTests(DeploymentFixture):
    def test_amplify_deploy_helper_uploads_starts_and_polls(self):
        result = self.deploy(
            branch="candidate",
            job_id="42",
            aws="""
if [[ "$*" == "amplify get-job"* ]]; then
  count=0
  if [ -f "$FAKE_STATUS_COUNT" ]; then count="$(cat "$FAKE_STATUS_COUNT")"; fi
  count=$((count + 1))
  echo "$count" >"$FAKE_STATUS_COUNT"
  if [ "$count" -eq 1 ]; then echo RUNNING; else echo SUCCEED; fi
fi
""",
            AMPLIFY_POLL_SECONDS="1",
            AMPLIFY_TIMEOUT_SECONDS="30",
            AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS="1",
            AMPLIFY_UPLOAD_MAX_TIME_SECONDS="5",
            AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS="5",
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("amplify create-deployment", self.aws_log.read_text())
        self.assertIn("amplify start-deployment", self.aws_log.read_text())
        self.assertIn("amplify get-job", self.aws_log.read_text())
        self.assertIn("--upload-file", self.curl_log.read_text())
        self.assertIn("--connect-timeout 1", self.curl_log.read_text())
        self.assertIn("--max-time 5", self.curl_log.read_text())
        self.assertIn("--retry-max-time 5", self.curl_log.read_text())
        self.assertEqual(
            self.output.read_text(encoding="utf-8"),
            "job_id=42\nstatus=SUCCEED\nterminal_confirmed=true\ncancellation_confirmed=false\n",
        )

    def test_amplify_deploy_helper_rejects_invalid_upload_timeouts(self):
        invalid_environments = (
            (
                {"AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS": "0"},
                "must be positive integers",
            ),
            (
                {
                    "AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS": "2",
                    "AMPLIFY_UPLOAD_MAX_TIME_SECONDS": "1",
                },
                "connect timeout must not exceed",
            ),
            (
                {
                    "AMPLIFY_TIMEOUT_SECONDS": "10",
                    "AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS": "1",
                    "AMPLIFY_UPLOAD_MAX_TIME_SECONDS": "6",
                    "AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS": "5",
                },
                "must fit within the overall timeout",
            ),
        )
        for overrides, expected_error in invalid_environments:
            with self.subTest(overrides=overrides):
                result = self.deploy(**overrides)
                self.assertEqual(result.returncode, 64)
                self.assertIn(expected_error, result.stderr)
                self.assertFalse(self.aws_log.exists())

    def test_terminal_failure_is_not_cancelled_again(self):
        for status in ("FAILED", "CANCELLED"):
            with self.subTest(status=status):
                self.output.unlink(missing_ok=True)
                result = self.deploy(
                    job_id="46", aws=f'if [[ "$*" == "amplify get-job"* ]]; then echo {status}; fi'
                )
                self.assertEqual(result.returncode, 1, result.stderr)
                self.assertNotIn("amplify stop-job", self.aws_log.read_text())
                self.assertEqual(
                    self.output.read_text().splitlines(),
                    [
                        "job_id=46",
                        f"status={status}",
                        "terminal_confirmed=true",
                        f"cancellation_confirmed={str(status == 'CANCELLED').lower()}",
                    ],
                )
