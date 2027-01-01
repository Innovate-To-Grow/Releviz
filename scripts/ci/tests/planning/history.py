import json
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase


class ReleaseHistoryFixture(TestCase):
    """Fake the GitHub CLI while retaining real jq filters."""

    script = Path(__file__).resolve().parents[4] / "scripts" / "ci" / "last-successful-release.sh"
    repository = "Innovate-To-Grow/Releviz"
    # A fake gh: every request is answered from a canned JSON file keyed by
    # its URL, and --jq is applied with the real jq. Paginated responses use
    # &page=2, &page=3, etc.; a missing next-page fixture ends the history.
    FAKE_GH = """#!/usr/bin/env bash
set -euo pipefail
filter=""
url=""
paginate=false
while [ $# -gt 0 ]; do
  case "$1" in
    api) shift ;;
    -H) shift 2 ;;
    --jq) filter="$2"; shift 2 ;;
    --paginate) paginate=true; shift ;;
    --*) echo "unsupported gh option: $1" >&2; exit 1 ;;
    *) url="$1"; shift ;;
  esac
done
page=1
request_url="$url"
while true; do
  file="${FAKE_GH_DIR}/$(printf '%s' "$request_url" | sha256sum | cut -c1-16).json"
  if [ ! -f "$file" ]; then
    if [ "$page" -gt 1 ]; then
      break
    fi
    echo "unexpected request: $request_url" >&2
    exit 1
  fi
  jq -r "$filter" "$file"
  if [ "$paginate" != true ]; then
    break
  fi
  page=$((page + 1))
  request_url="${url}&page=${page}"
done
"""

    @staticmethod
    def route(url: str) -> str:
        import hashlib

        return hashlib.sha256(url.encode("utf-8")).hexdigest()[:16] + ".json"

    def run_script(self, surface: str, responses: dict[str, object]) -> subprocess.CompletedProcess:
        with TemporaryDirectory() as directory:
            root = Path(directory)
            gh = root / "bin" / "gh"
            gh.parent.mkdir()
            gh.write_text(self.FAKE_GH, encoding="utf-8")
            gh.chmod(0o755)
            for url, body in responses.items():
                (root / self.route(url)).write_text(json.dumps(body), encoding="utf-8")
            return subprocess.run(
                ["bash", str(self.script), surface],
                env={
                    **os.environ,
                    "PATH": f"{gh.parent}:{os.environ['PATH']}",
                    "FAKE_GH_DIR": str(root),
                    "GITHUB_REPOSITORY": self.repository,
                },
                text=True,
                capture_output=True,
                check=False,
            )

    def orchestrated_runs(self, *runs, page: int = 1):
        url = (
            f"repos/{self.repository}/actions/workflows/release.yml/runs"
            "?branch=main&status=completed&per_page=50"
        )
        if page > 1:
            url += f"&page={page}"
        return {
            url: {
                "workflow_runs": [
                    {"id": run_id, "created_at": created_at, "head_sha": sha, "event": event}
                    for run_id, created_at, sha, event, _jobs in runs
                ]
            },
            **{
                f"repos/{self.repository}/actions/runs/{run_id}/jobs?per_page=100": {
                    "jobs": [{"name": name, "conclusion": conclusion} for name, conclusion in jobs]
                }
                for run_id, _created_at, _sha, _event, jobs in runs
            },
        }

    def workflow_runs(self, workflow: str, *runs):
        return {
            f"repos/{self.repository}/actions/workflows/{workflow}/runs"
            "?branch=main&status=success&per_page=1": {
                "workflow_runs": [
                    {"created_at": created_at, "head_sha": sha} for created_at, sha in runs
                ]
            }
        }
