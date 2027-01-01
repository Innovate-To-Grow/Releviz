from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from scripts.ci.plan_django_tests import APPS, select_apps
from scripts.ci.plan_e2e_tests import ALL_PROJECTS, read_changed_files, select_matrix


class DjangoPlannerTests(TestCase):
    def test_explicit_full_mode_runs_every_app_for_a_narrow_pr(self):
        self.assertEqual(
            select_apps(
                "pull_request",
                ["src/api/apps/scheduling/endpoints/events/crud.py"],
                full=True,
            ),
            list(APPS),
        )

    def test_push_runs_every_app(self):
        self.assertEqual(
            select_apps("push", ["src/api/apps/core/views/maintenance.py"]), list(APPS)
        )

    def test_shared_backend_change_runs_every_app(self):
        self.assertEqual(select_apps("pull_request", ["src/api/config/urls.py"]), list(APPS))

    def test_scheduling_change_is_focused(self):
        self.assertEqual(
            select_apps("pull_request", ["src/api/apps/scheduling/endpoints/events/crud.py"]),
            ["scheduling"],
        )

    def test_auth_change_includes_dependent_apps(self):
        self.assertEqual(
            select_apps("pull_request", ["src/api/apps/authn/models/members/member.py"]),
            ["authn", "mail", "scheduling"],
        )

    def test_mail_change_uses_current_app_name_and_includes_scheduling(self):
        self.assertEqual(
            select_apps("pull_request", ["src/api/apps/mail/services/dispatch.py"]),
            ["mail", "scheduling"],
        )


class E2EPlannerTests(TestCase):
    def test_explicit_full_mode_runs_every_browser_and_spec(self):
        matrix = select_matrix(
            "pull_request",
            ["src/e2e/checks/accessibility.spec.js"],
            full=True,
        )

        self.assertEqual([item["project"] for item in matrix], list(ALL_PROJECTS))
        self.assertTrue(all(item["spec_args"] == "" for item in matrix))

    def test_push_runs_all_browsers(self):
        matrix = select_matrix("push", ["src/web/app/(home)/page.js"])
        self.assertEqual([item["project"] for item in matrix], list(ALL_PROJECTS))

    def test_normal_pr_uses_chromium(self):
        self.assertEqual(
            select_matrix("pull_request", ["src/web/app/(home)/page.js"]),
            [{"project": "chromium", "spec_args": ""}],
        )

    def test_accessibility_pr_uses_all_browsers_and_selected_spec(self):
        matrix = select_matrix("pull_request", ["src/e2e/checks/accessibility.spec.js"])
        self.assertEqual([item["project"] for item in matrix], list(ALL_PROJECTS))
        self.assertTrue(
            all(item["spec_args"] == "src/e2e/checks/accessibility.spec.js" for item in matrix)
        )

    def test_accessibility_helpers_run_every_browser(self):
        for helper in ("checks/overflow", "checks/phone-email", "helpers/accessibility"):
            with self.subTest(helper=helper):
                matrix = select_matrix("pull_request", [f"src/e2e/{helper}.js"])
                self.assertEqual([item["project"] for item in matrix], list(ALL_PROJECTS))
                self.assertTrue(all(item["spec_args"] == "" for item in matrix))

    def test_missing_changed_file_is_empty(self):
        with TemporaryDirectory() as directory:
            self.assertEqual(read_changed_files(Path(directory) / "missing.txt"), [])
