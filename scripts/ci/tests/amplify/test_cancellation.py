from .deployment import DeploymentFixture


class AmplifyCancellationTests(DeploymentFixture):
    def test_amplify_deploy_helper_cancels_after_upload_timeout(self):
        result = self.deploy(
            job_id="45",
            curl_exit=28,
            aws="""
if [[ "$*" == "amplify stop-job"* ]]; then
  touch "$FAKE_STOPPED"
elif [[ "$*" == "amplify get-job"* ]]; then
  if [ -f "$FAKE_STOPPED" ]; then echo CANCELLED; else echo CREATED; fi
fi
""",
            AMPLIFY_TIMEOUT_SECONDS="10",
            AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS="1",
            AMPLIFY_UPLOAD_MAX_TIME_SECONDS="2",
            AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS="2",
            AMPLIFY_CANCEL_POLL_SECONDS="1",
        )
        self.assertEqual(result.returncode, 28, result.stderr)
        self.assertIn("--connect-timeout 1", self.curl_log.read_text())
        self.assertIn("--max-time 2", self.curl_log.read_text())
        self.assertIn("--retry-max-time 2", self.curl_log.read_text())
        self.assertIn("amplify stop-job", self.aws_log.read_text())
        self.assertNotIn("amplify start-deployment", self.aws_log.read_text())
        self.assertIn("status=CANCELLED", self.output.read_text())

    def test_amplify_deploy_helper_retries_stop_and_confirms_timed_out_job(self):
        result = self.deploy(
            job_id="43",
            real_sleep=True,
            aws="""
if [[ "$*" == "amplify get-job"* ]]; then
  if [ -f "$FAKE_STOPPED" ]; then echo CANCELLED; else echo RUNNING; fi
elif [[ "$*" == "amplify stop-job"* ]]; then
  count=0
  if [ -f "$FAKE_STOP_COUNT" ]; then count="$(cat "$FAKE_STOP_COUNT")"; fi
  count=$((count + 1))
  echo "$count" >"$FAKE_STOP_COUNT"
  if [ "$count" -eq 1 ]; then exit 1; fi
  touch "$FAKE_STOPPED"
fi
""",
            AMPLIFY_POLL_SECONDS="1",
            AMPLIFY_TIMEOUT_SECONDS="3",
            AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS="1",
            AMPLIFY_UPLOAD_MAX_TIME_SECONDS="1",
            AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS="1",
            AMPLIFY_STOP_ATTEMPTS="3",
            AMPLIFY_CANCEL_POLLS_PER_ATTEMPT="1",
            AMPLIFY_CANCEL_POLL_SECONDS="1",
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Timed out waiting", result.stderr)
        self.assertEqual(self.aws_log.read_text().count("amplify stop-job"), 2)
        self.assertIn(
            "Amplify deployment is terminal: branch=main, job=43, status=CANCELLED",
            result.stderr,
        )
        self.assertEqual(
            self.output.read_text(encoding="utf-8"),
            "job_id=43\nstatus=CANCELLED\nterminal_confirmed=true\ncancellation_confirmed=true\n",
        )

    def test_amplify_deploy_helper_hard_fails_when_cancellation_is_unconfirmed(self):
        result = self.deploy(
            job_id="44",
            aws="""
if [[ "$*" == "amplify start-deployment"* ]]; then
  exit 1
elif [[ "$*" == "amplify get-job"* ]]; then
  echo RUNNING
elif [[ "$*" == "amplify stop-job"* ]]; then
  exit 1
fi
""",
            AMPLIFY_STOP_ATTEMPTS="2",
            AMPLIFY_CANCEL_POLLS_PER_ATTEMPT="1",
            AMPLIFY_CANCEL_POLL_SECONDS="1",
        )
        self.assertEqual(result.returncode, 75)
        self.assertEqual(self.aws_log.read_text().count("amplify stop-job"), 2)
        self.assertIn("branch=main, job=44, last_status=RUNNING", result.stderr)
        self.assertIn("Do not start a retry or rollback job", result.stderr)
        self.assertEqual(
            self.output.read_text(encoding="utf-8"),
            "job_id=44\nstatus=RUNNING\nterminal_confirmed=false\ncancellation_confirmed=false\n",
        )
