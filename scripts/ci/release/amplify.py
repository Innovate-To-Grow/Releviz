"""Validate upload deadlines, cancellation checks and job evidence."""

from __future__ import annotations

import re
from pathlib import Path

from scripts.ci.release.paths import AMPLIFY_DEPLOY_SCRIPT, ROOT


def amplify_deploy_script_errors(root: Path = ROOT) -> list[str]:
    """Ensure manual Amplify uploads are started, polled, and fail closed."""

    errors: list[str] = []
    script_path = root / AMPLIFY_DEPLOY_SCRIPT.relative_to(ROOT)
    if not script_path.exists():
        return ["manual Amplify deployment helper is missing"]

    source = script_path.read_text(encoding="utf-8")
    required_patterns = {
        r"amplify create-deployment": "create-deployment call",
        r"--upload-file": "presigned ZIP upload",
        r"--connect-timeout": "a bounded presigned-upload connection",
        r"--max-time": "a bounded presigned upload",
        r"--retry-max-time": "a bounded presigned-upload retry window",
        r"AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS": (
            "a configurable presigned-upload connection timeout"
        ),
        r"AMPLIFY_UPLOAD_MAX_TIME_SECONDS": ("a configurable presigned-upload maximum time"),
        r"AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS": (
            "a configurable presigned-upload retry maximum time"
        ),
        r"helper_started_seconds=\$SECONDS": "an overall timeout clock from helper entry",
        r"deadline=\$\(\(helper_started_seconds\s*\+": (
            "an overall deadline derived from helper entry"
        ),
        r"upload maximum and retry time must fit within the overall timeout": (
            "upload-timeout validation against the overall deadline"
        ),
        r"amplify start-deployment": "start-deployment call",
        r"amplify get-job": "deployment status polling",
        r"amplify stop-job": "failed or interrupted deployment cancellation",
        r'stop_attempts="\$\{AMPLIFY_STOP_ATTEMPTS:-5\}"': ("five bounded cancellation attempts"),
        r'cancel_polls_per_attempt="\$\{AMPLIFY_CANCEL_POLLS_PER_ATTEMPT:-12\}"': (
            "twelve bounded terminal polls per cancellation attempt"
        ),
        r'cancel_poll_seconds="\$\{AMPLIFY_CANCEL_POLL_SECONDS:-5\}"': (
            "five-second cancellation polling"
        ),
        r"terminal_confirmed": "persisted terminal-state evidence",
        r"cancellation_confirmed": "persisted cancellation evidence",
        r"GITHUB_OUTPUT": "persisted deployment job evidence",
        r"AMPLIFY_CANCELLATION_UNCONFIRMED_EXIT_CODE": (
            "a distinct unconfirmed-cancellation failure"
        ),
        r"Do not start a retry or rollback job": ("an explicit active-job rollback safety warning"),
        r"trap\s+'exit 130'\s+INT": "interrupt cleanup",
        r"trap\s+'exit 143'\s+TERM": "termination cleanup",
        r"SUCCEED": "successful terminal state",
        r"FAILED \| CANCELLED": "failed terminal states",
        r"Timed out waiting": "bounded deployment timeout",
    }
    for pattern, description in required_patterns.items():
        if not re.search(pattern, source):
            errors.append(f"manual Amplify deployment helper omits {description}")
    return errors
