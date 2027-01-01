"""Automatic release eligibility and coordination of environment approvals."""

from __future__ import annotations

from scripts.ci.release.common import RELEASE_SHA_EXPRESSION_RE
from scripts.ci.release.paths import PRODUCTION_RELEASE_WORKFLOWS

AUTOMATIC_RELEASE_GUARD_RE = (
    r"github\.event\.workflow_run\.conclusion\s*==\s*'success'\s*&&\s*"
    r"github\.event\.workflow_run\.event\s*==\s*'push'\s*&&\s*"
    r"github\.event\.workflow_run\.head_branch\s*==\s*'main'\s*&&\s*"
    r"github\.event\.workflow_run\.head_repository\.full_name\s*==\s*github\.repository"
)

# Invariants the orchestrating workflow must keep: it alone listens to CI,
# scopes every surface without credentials, and calls the affected surfaces
# side by side so their environment gates are reviewed together.
ORCHESTRATOR_RULES = {
    (
        r"workflow_run:\s*\n\s*workflows:\s*\[CI\]\s*\n\s*types:\s*\[completed\]"
        r"\s*\n\s*branches:\s*\[main\]"
    ): "automatic release requests from CI runs on main",
    r"workflow_dispatch:": "manual dispatch",
    r"description: Type DEPLOY to release": "the DEPLOY confirmation input",
    AUTOMATIC_RELEASE_GUARD_RE: (
        "an automatic-release guard for successful push CI runs on main from this repository"
    ),
    r"actions:\s*read": "GitHub Actions artifact read permission",
    r"deployments:\s*write": "deployment permission for the surface environments",
    r"id-token:\s*write": "OIDC permission for the surface workflows",
    r"cancel-in-progress:\s*false": "non-cancelling release concurrency",
    r"DEPLOY_SHA:\s*" + RELEASE_SHA_EXPRESSION_RE: "the release commit as the deploy SHA",
    r"fetch-depth:\s*0": "full history for change scoping",
    r"if:\s*\$\{\{\s*always\(\)[^}]*\}\}[\s\S]{0,1600}GITHUB_STEP_SUMMARY": (
        "an always-written release summary"
    ),
    **{
        rf"uses:\s*\./\.github/actions/release-scope\s*\n\s*with:\s*\n\s*surface:\s*{scope}\b": (
            f"the no-credential {scope} change scope"
        )
        for scope in PRODUCTION_RELEASE_WORKFLOWS
    },
    **{
        (
            rf"\n  {scope}:\s*\n\s*needs:\s*scope\s*\n"
            rf"\s*if:\s*\$\{{\{{\s*needs\.scope\.outputs\.{scope}\s*==\s*'true'\s*\}}\}}\s*\n"
            rf"\s*uses:\s*\./\.github/workflows/release-{scope}\.yml\s*\n\s*with:\s*\n"
            rf"\s*deploy-sha:\s*{RELEASE_SHA_EXPRESSION_RE}\s*\n"
            r"\s*trigger-event:\s*\$\{\{\s*github\.event_name\s*\}\}\s*\n"
            r"\s*confirmation:\s*\$\{\{\s*inputs\.confirmation\s*\}\}"
        ): (
            f"a {scope} surface job that depends only on the scope job, runs only when the "
            f"{scope} changed, and calls the {scope} workflow with the release commit"
        )
        for scope in PRODUCTION_RELEASE_WORKFLOWS
    },
}

# Text the orchestrator may not contain: approvals and credentials belong to
# the surface workflows' environment-gated jobs, never to the caller.
FORBIDDEN_ORCHESTRATOR_RULES = {
    r"environment:": "an environment gate of its own",
    r"aws |configure-aws-credentials": "cloud credentials",
    r"\$\{\{\s*secrets\.": "GitHub secrets",
    (
        r"needs:[^\n]*\b(backend|frontend)\b[^\n]*\n(\s*if:[^\n]*\n)?"
        r"\s*uses:\s*\./\.github/workflows/release-"
    ): "a surface job that waits for another surface (it would ask for a second approval)",
}
