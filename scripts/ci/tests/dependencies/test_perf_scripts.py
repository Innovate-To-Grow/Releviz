from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import unittest
from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

from scripts.perf import runtime
from scripts.perf.http_requests import schedule_body
from scripts.perf.run_http_scale_scenario import parse_args
from scripts.perf.scale_data import percentile

ROOT = Path(__file__).resolve().parents[4]
PREPARE_SCENARIO = ROOT / "scripts/perf/prepare_scale_scenario.py"


def load_prepare_scenario():
    spec = importlib.util.spec_from_file_location("prepare_scale_scenario", PREPARE_SCENARIO)
    if spec is None or spec.loader is None:
        raise RuntimeError("could not load prepare_scale_scenario.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class PrepareScaleScenarioTests(unittest.TestCase):
    def test_access_tokens_are_bound_to_durable_sessions(self):
        module = load_prepare_scenario()
        member = object()
        issue_session_refresh_token = Mock(
            return_value=SimpleNamespace(access_token="session-bound-access-token")
        )
        security_module = ModuleType("apps.authn.services.security")
        security_module.issue_session_refresh_token = issue_session_refresh_token

        with patch.dict(
            sys.modules,
            {"apps.authn.services.security": security_module},
        ):
            token = module.access_token_for(member)

        self.assertEqual(token, "session-bound-access-token")
        issue_session_refresh_token.assert_called_once_with(member)


class RunE2EScriptTests(unittest.TestCase):
    def test_backend_commands_use_the_repository_environment(self):
        source = (ROOT / "scripts/run-e2e.sh").read_text(encoding="utf-8")

        self.assertIn(
            'python_bin="${PYTHON_BIN:-${repository_root}/src/api/.venv/bin/python}"',
            source,
        )
        self.assertEqual(source.count('"$python_bin" src/api/manage.py'), 2)
        self.assertNotIn("python3 src/api/manage.py", source)

        wait_source = (ROOT / "scripts/db/wait-for-postgres.sh").read_text(encoding="utf-8")
        self.assertIn(
            'python_bin="${PYTHON_BIN:-${repository_root}/src/api/.venv/bin/python}"',
            wait_source,
        )
        self.assertEqual(wait_source.count("\"$python_bin\" - <<'PY'"), 2)
        self.assertNotIn("python3 - <<PY", wait_source)


class ScaleCommandTests(unittest.TestCase):
    def test_commands_load_outside_the_checkout_without_django_setup(self):
        with TemporaryDirectory() as directory:
            for command in (
                "prepare_scale_scenario",
                "run_http_scale_scenario",
                "benchmark_email_drain",
                "benchmark_aggregation",
            ):
                with self.subTest(command=command):
                    result = subprocess.run(
                        [
                            sys.executable,
                            str(PREPARE_SCENARIO.with_name(f"{command}.py")),
                            "--help",
                        ],
                        cwd=directory,
                        text=True,
                        capture_output=True,
                        check=True,
                    )
                    self.assertIn(command, result.stdout)

    def test_preparation_rejects_remote_or_shared_databases(self):
        args = SimpleNamespace(
            allow_remote_database=False, allow_nonperformance_database_name=False
        )
        for details, expected in (
            (("sqlite", "", "test"), "PostgreSQL"),
            (("postgresql", "db.example", "test"), "non-loopback"),
            (("postgresql", "localhost", "shared"), "must contain"),
        ):
            with (
                self.subTest(details=details),
                patch.object(runtime, "_database_details", return_value=details),
            ):
                with self.assertRaisesRegex(RuntimeError, expected):
                    runtime.assert_safe_database(args)
        with patch.object(
            runtime, "_database_details", return_value=("postgresql", "", "perf_local")
        ):
            self.assertEqual(runtime.assert_safe_database(args)["host"], "local-socket")

    def test_simulated_delivery_disallows_real_providers(self):
        conf = ModuleType("django.conf")
        conf.settings = SimpleNamespace(
            EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"
        )
        with (
            patch.dict(sys.modules, {"django.conf": conf}),
            patch.object(
                runtime, "_database_details", return_value=("postgresql", "127.0.0.1", "test_perf")
            ),
        ):
            self.assertEqual(runtime.assert_safe_runtime()["database"], "test_perf")
            conf.settings.USE_SES_EMAIL_PROVIDER = True
            with self.assertRaisesRegex(RuntimeError, "SES"):
                runtime.assert_safe_runtime()
            conf.settings.USE_SES_EMAIL_PROVIDER = False
            conf.settings.EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
            with self.assertRaisesRegex(RuntimeError, "non-simulator"):
                runtime.assert_safe_runtime()

    def test_schedule_data_matches_scale_and_expected_version(self):
        payload = json.loads(schedule_body(2, 8))
        self.assertEqual(payload["expectedVersion"], 8)
        self.assertEqual(payload["submitted"], 1)
        for channel in ("availabilityInperson", "availabilityVirtual"):
            self.assertEqual(len(payload[channel]), 1_000)
            self.assertEqual(set(payload[channel]), {0, 0.25, 0.5, 0.75, 1})
        self.assertEqual(percentile([0.2, 1.4, 0.8], 95), 1.4)

    def test_http_target_and_event_confirmation_are_checked_before_access(self):
        base = ["scenario", "--event-code", "PERF", "--manifest", "unused"]
        for arguments, error in (
            (["--confirm-code", "OTHER"], "must exactly match"),
            (["--confirm-code", "PERF", "--base-url", "https://example.org"], "remote targets"),
        ):
            with self.subTest(arguments=arguments), patch.object(sys, "argv", base + arguments):
                with redirect_stderr(StringIO()) as output, self.assertRaises(SystemExit):
                    parse_args()
                self.assertIn(error, output.getvalue())


if __name__ == "__main__":
    unittest.main()
