#!/usr/bin/env python3
"""Keep runtime requirements, Terraform, and deployment workflows aligned."""

from __future__ import annotations

import sys
from pathlib import Path

if not __package__:
    # The workflow invokes this script by path, outside its package.
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from scripts.ci.infrastructure.administrator import production_default_admin_task_errors
from scripts.ci.infrastructure.bootstrap import bootstrap_infrastructure_errors
from scripts.ci.infrastructure.headers import (
    production_amplify_custom_headers_errors,
    production_amplify_custom_headers_policy_errors,
)
from scripts.ci.infrastructure.network import (
    production_alb_security_group_errors,
    production_ecs_task_definition_errors,
    production_proxy_configuration_errors,
)
from scripts.ci.infrastructure.production import production_infrastructure_errors
from scripts.ci.infrastructure.runtime import (
    required_runtime_environment,
    terraform_environment_names,
)
from scripts.ci.infrastructure.workers import (
    production_worker_entrypoint_errors,
    production_worker_errors,
)
from scripts.ci.release.amplify import amplify_deploy_script_errors
from scripts.ci.release.checks import production_cd_errors
from scripts.ci.release.paths import (
    PRODUCTION_AMPLIFY_CUSTOM_HEADERS,
    PRODUCTION_SETTINGS,
    RETIRED_STAGING_PATHS,
    ROOT,
    TERRAFORM_ENVIRONMENTS,
    production_release_paths,
)

__all__ = [
    "required_runtime_environment",
    "terraform_environment_names",
    "production_release_paths",
    "production_cd_errors",
    "amplify_deploy_script_errors",
    "production_alb_security_group_errors",
    "production_proxy_configuration_errors",
    "production_ecs_task_definition_errors",
    "production_worker_errors",
    "production_worker_entrypoint_errors",
    "production_default_admin_task_errors",
    "production_amplify_custom_headers_policy_errors",
    "production_amplify_custom_headers_errors",
    "deployment_contract_errors",
    "main",
]


def deployment_contract_errors(root: Path = ROOT) -> list[str]:
    errors: list[str] = []
    custom_headers_path = root / PRODUCTION_AMPLIFY_CUSTOM_HEADERS.relative_to(ROOT)
    if custom_headers_path.exists():
        errors.extend(
            production_amplify_custom_headers_policy_errors(
                custom_headers_path.read_text(encoding="utf-8")
            )
        )
    else:
        errors.append("production Amplify custom-header policy is missing")

    settings_path = root / PRODUCTION_SETTINGS.relative_to(ROOT)
    required = required_runtime_environment(settings_path.read_text(encoding="utf-8"))

    for environment, path in TERRAFORM_ENVIRONMENTS.items():
        candidate = root / path.relative_to(ROOT)
        provided = terraform_environment_names(candidate.read_text(encoding="utf-8"))
        missing = sorted(required - provided)
        if missing:
            errors.append(f"{environment} Terraform omits runtime settings: {', '.join(missing)}")

    errors.extend(production_cd_errors(root))
    errors.extend(amplify_deploy_script_errors(root))

    for relative_path in RETIRED_STAGING_PATHS:
        candidate = root / relative_path
        exists = candidate.is_file() or (
            candidate.is_dir()
            and any(
                ".terraform" not in path.relative_to(candidate).parts
                for path in candidate.rglob("*")
            )
        )
        if exists:
            errors.append(f"retired staging path remains: {relative_path}")
    errors.extend(production_infrastructure_errors(root))
    errors.extend(bootstrap_infrastructure_errors(root))
    return errors


def main() -> int:
    errors = deployment_contract_errors()
    if errors:
        print("Deployment contract validation failed:", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1
    print("Production CD and Terraform retain their release safety invariants.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
