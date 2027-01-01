"""Check release workflows and the shared actions they call."""

from __future__ import annotations

import re
from pathlib import Path

from scripts.ci.release.actions import (
    LAST_RELEASE_SCRIPT_RULES,
    RELEASE_PREFLIGHT_RULES,
    RELEASE_SCOPE_RULES,
)
from scripts.ci.release.backend import BACKEND_RELEASE_ORDER, BACKEND_RULES
from scripts.ci.release.common import (
    COMMON_RELEASE_WORKFLOW_RULES,
    FORBIDDEN_RELEASE_WORKFLOW_RULES,
    FORBIDDEN_SURFACE_WORKFLOW_RULES,
    SCOPED_FORBIDDEN_RELEASE_WORKFLOW_RULES,
)
from scripts.ci.release.frontend import FRONTEND_RELEASE_ORDER, FRONTEND_RULES
from scripts.ci.release.orchestrator import FORBIDDEN_ORCHESTRATOR_RULES, ORCHESTRATOR_RULES
from scripts.ci.release.paths import (
    PRODUCTION_RELEASE_WORKFLOWS,
    RETIRED_RELEASE_WORKFLOWS,
    ROOT,
    production_release_paths,
)

SCOPED_RELEASE_WORKFLOW_RULES = {
    "backend": BACKEND_RULES,
    "frontend": FRONTEND_RULES,
}

RELEASE_STEP_ORDERS = {
    "backend": BACKEND_RELEASE_ORDER,
    "frontend": FRONTEND_RELEASE_ORDER,
}


def _rule_errors(source, label, *, required, forbidden=()):
    errors = []
    for rules, prohibited in ((required, False), (forbidden, True)):
        for group in rules:
            for pattern, description in group.items():
                present = bool(re.search(pattern, source, re.MULTILINE | re.DOTALL))
                if present == prohibited:
                    problem = "retains" if prohibited else "omits"
                    errors.append(f"{label} {problem} {description}")
    return errors


def _step_positions(source: str, names: tuple[str, ...]) -> list[int]:
    return [source.find(f"- name: {name}") for name in names]


def production_cd_errors(root: Path = ROOT) -> list[str]:
    """Ensure the split production releases stay explicit, gated, and health-checked."""

    errors: list[str] = []
    paths = production_release_paths(root)

    for retired in RETIRED_RELEASE_WORKFLOWS:
        if (root / retired).exists():
            errors.append(f"retired release workflow remains: {retired}")

    orchestrator = paths["orchestrator"]
    if not orchestrator.exists():
        errors.append("production release workflow is missing")
    else:
        source = orchestrator.read_text(encoding="utf-8")
        errors.extend(
            _rule_errors(
                source,
                "production release",
                required=(ORCHESTRATOR_RULES,),
                forbidden=(FORBIDDEN_ORCHESTRATOR_RULES,),
            )
        )

    for scope in PRODUCTION_RELEASE_WORKFLOWS:
        path = paths[scope]
        if not path.exists():
            errors.append(f"{scope} release workflow is missing")
            continue
        source = path.read_text(encoding="utf-8")
        label = f"{scope} release"
        errors.extend(
            _rule_errors(
                source,
                label,
                required=(COMMON_RELEASE_WORKFLOW_RULES, SCOPED_RELEASE_WORKFLOW_RULES[scope]),
                forbidden=(
                    FORBIDDEN_RELEASE_WORKFLOW_RULES,
                    FORBIDDEN_SURFACE_WORKFLOW_RULES,
                    SCOPED_FORBIDDEN_RELEASE_WORKFLOW_RULES[scope],
                ),
            )
        )
        scope_pattern = rf"release-preflight\s*\n\s*with:\s*\n\s*scope:\s*{scope}\b"
        if not re.search(scope_pattern, source, re.MULTILINE):
            errors.append(f"{label} omits the {scope} preflight scope")
        gate_pattern = (
            rf"\n  release:\s*\n[\s\S]{{0,600}}concurrency:\s*\n\s*group:\s*release-{scope}\b"
        )
        if not re.search(gate_pattern, source, re.MULTILINE):
            errors.append(f"{label} omits its own release-job concurrency group")
        positions = _step_positions(source, RELEASE_STEP_ORDERS[scope])
        if any(position < 0 for position in positions):
            missing = [
                name
                for name, position in zip(RELEASE_STEP_ORDERS[scope], positions, strict=True)
                if position < 0
            ]
            errors.append(f"{label} omits ordered steps: {', '.join(missing)}")
        elif positions != sorted(positions):
            errors.append(f"{label} runs its release steps out of the reviewed order")

    preflight = paths["preflight"]
    if not preflight.exists():
        errors.append("release preflight action is missing")
    else:
        source = preflight.read_text(encoding="utf-8")
        errors.extend(
            _rule_errors(source, "release preflight", required=(RELEASE_PREFLIGHT_RULES,))
        )
        if re.search(r"\$\{\{\s*secrets\.", source):
            errors.append("release preflight retains GitHub secrets")

    scope_action = paths["scope-action"]
    if not scope_action.exists():
        errors.append("release scope action is missing")
    else:
        source = scope_action.read_text(encoding="utf-8")
        errors.extend(_rule_errors(source, "release scope", required=(RELEASE_SCOPE_RULES,)))
        if re.search(r"aws |configure-aws-credentials", source):
            errors.append("release scope must not use cloud credentials")

    last_release = paths["last-release"]
    if not last_release.exists():
        errors.append("last-successful-release script is missing")
    else:
        source = last_release.read_text(encoding="utf-8")
        errors.extend(
            _rule_errors(
                source, "last-successful-release script", required=(LAST_RELEASE_SCRIPT_RULES,)
            )
        )
        if re.search(r"aws |configure-aws-credentials", source):
            errors.append("last-successful-release script must not use cloud credentials")

    return errors
