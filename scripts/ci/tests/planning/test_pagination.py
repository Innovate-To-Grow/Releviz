from .history import ReleaseHistoryFixture


class PaginatedReleaseHistoryTests(ReleaseHistoryFixture):
    def test_finds_success_beyond_the_first_fifty_runs(self):
        released, legacy = "a" * 40, "b" * 40
        responses = {
            **self.orchestrated_runs(
                *(
                    (
                        run_id,
                        "2026-09-23T10:00:00Z",
                        f"{run_id:040x}",
                        "workflow_run",
                        [
                            ("frontend / Release frontend to production", "success"),
                            (
                                "backend / Release backend to production",
                                "skipped" if run_id % 2 else "failure",
                            ),
                        ],
                    )
                    for run_id in range(100, 50, -1)
                )
            ),
            **self.orchestrated_runs(
                (
                    50,
                    "2026-09-22T10:00:00Z",
                    released,
                    "workflow_run",
                    [("backend / Release backend to production", "success")],
                ),
                (
                    49,
                    "2026-09-21T10:00:00Z",
                    "c" * 40,
                    "workflow_run",
                    [("backend / Release backend to production", "success")],
                ),
                page=2,
            ),
            **self.workflow_runs("release-backend.yml", ("2026-09-01T00:00:00Z", legacy)),
        }
        result = self.run_script("backend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), released)

    def test_falls_back_when_paginated_history_has_no_success(self):
        legacy = "d" * 40
        responses = {
            **self.orchestrated_runs(
                *(
                    (
                        run_id,
                        "2026-09-23T10:00:00Z",
                        f"{run_id:040x}",
                        "workflow_run",
                        [("backend / Release backend to production", "skipped")],
                    )
                    for run_id in range(100, 50, -1)
                )
            ),
            **self.orchestrated_runs(
                (
                    50,
                    "2026-09-22T10:00:00Z",
                    "e" * 40,
                    "workflow_run",
                    [("backend / Release backend to production", "failure")],
                ),
                page=2,
            ),
            **self.workflow_runs("release-backend.yml"),
            **self.workflow_runs("deploy-prod.yml", ("2026-09-01T00:00:00Z", legacy)),
        }
        result = self.run_script("backend", responses)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), legacy)
