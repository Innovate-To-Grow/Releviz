from .history import ReleaseHistoryFixture


class LastSuccessfulReleaseTests(ReleaseHistoryFixture):
    def test_rejects_unknown_surfaces(self):
        # The infrastructure surface was folded into the backend release.
        for surface in ("database", "infrastructure"):
            with self.subTest(surface=surface):
                result = self.run_script(surface, {})
                self.assertEqual(result.returncode, 2)
                self.assertIn("usage:", result.stderr)

    def test_answers_from_the_surface_job_not_the_run(self):
        newest, older = "a" * 40, "b" * 40
        responses = {
            **self.orchestrated_runs(
                # The newest run released the frontend but the backend failed.
                (
                    2,
                    "2026-09-22T10:00:00Z",
                    newest,
                    "workflow_run",
                    [
                        ("Decide which surfaces changed", "success"),
                        ("backend / Release backend to production", "failure"),
                        ("frontend / Release frontend to production", "success"),
                        ("Summarize the production release", "failure"),
                    ],
                ),
                (
                    1,
                    "2026-09-21T10:00:00Z",
                    older,
                    "workflow_run",
                    [
                        ("backend / Release backend to production", "success"),
                        ("frontend / Release frontend to production", "skipped"),
                    ],
                ),
            ),
            **self.workflow_runs("release-backend.yml"),
            **self.workflow_runs("release-frontend.yml"),
        }
        for surface, expected in (
            ("backend", older),
            ("frontend", newest),
        ):
            with self.subTest(surface=surface):
                result = self.run_script(surface, responses)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(result.stdout.strip(), expected)

    def test_ignores_orchestrated_runs_from_other_events(self):
        pushed, released = "c" * 40, "d" * 40
        responses = {
            **self.orchestrated_runs(
                (
                    3,
                    "2026-09-22T10:00:00Z",
                    pushed,
                    "push",
                    [("backend / Release backend to production", "success")],
                ),
                (
                    2,
                    "2026-09-21T10:00:00Z",
                    released,
                    "workflow_dispatch",
                    [("backend / Release backend to production", "success")],
                ),
            ),
            **self.workflow_runs("release-backend.yml"),
        }
        result = self.run_script("backend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), released)

    def test_a_newer_lone_dispatch_of_the_surface_wins(self):
        orchestrated, rollback = "e" * 40, "f" * 40
        responses = {
            **self.orchestrated_runs(
                (
                    1,
                    "2026-09-21T10:00:00Z",
                    orchestrated,
                    "workflow_run",
                    [("frontend / Release frontend to production", "success")],
                ),
            ),
            **self.workflow_runs("release-frontend.yml", ("2026-09-21T12:00:00Z", rollback)),
        }
        result = self.run_script("frontend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), rollback)

        # An older lone dispatch loses to the orchestrated release.
        responses.update(
            self.workflow_runs("release-frontend.yml", ("2026-09-20T12:00:00Z", rollback))
        )
        result = self.run_script("frontend", responses)
        self.assertEqual(result.stdout.strip(), orchestrated)

    def test_falls_back_to_the_retired_single_workflow_then_to_nothing(self):
        legacy = "1" * 40
        responses = {
            **self.orchestrated_runs(),
            **self.workflow_runs("release-backend.yml"),
            **self.workflow_runs("deploy-prod.yml", ("2026-09-01T00:00:00Z", legacy)),
        }
        result = self.run_script("backend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), legacy)

        responses.update(self.workflow_runs("deploy-prod.yml"))
        result = self.run_script("backend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "")

    def test_a_malformed_commit_is_never_reported(self):
        responses = {
            **self.orchestrated_runs(
                (
                    1,
                    "2026-09-21T10:00:00Z",
                    "not-a-sha",
                    "workflow_run",
                    [("backend / Release backend to production", "success")],
                ),
            ),
            **self.workflow_runs("release-backend.yml"),
        }
        result = self.run_script("backend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "")
