"""Keep new source modules small and group files in leaf directories."""

from collections import defaultdict
from pathlib import Path
from unittest import TestCase

from .surface import load_audit

# These paths belong to tools that load a single configuration or generated lock.
LONG_FILES = {
    ".github/actions/release-preflight/action.yml",
    ".github/workflows/ci.yml",
    ".github/workflows/release-backend.yml",
    ".github/workflows/release-frontend.yml",
    "AGENTS.md",
    "infra/bootstrap/main.tf",
    "infra/prod/main.tf",
    "infra/prod/variables.tf",
    "package-lock.json",
    "src/api/config/settings/base.py",
    "src/api/requirements/base.txt",
    "src/api/requirements/local.txt",
    "src/api/requirements/production.txt",
    "src/web/package-lock.docker.json",
}

# Keep exceptions local to the names a tool loads. An extra source file next to
# these entry points must still fail even when the directory is already mixed.
MIXED_ROOTS = {
    ".": (
        ".gitignore .pre-commit-config.yaml AGENTS.md README.md docker-compose.e2e.yml "
        "package-lock.json package.json ruff.toml"
    ),
    ".github": "dependabot.yml",
    # Terraform discovers tests under each module's tests/ directory.
    "infra/bootstrap": ".terraform.lock.hcl README.md main.tf provision-amplify.sh",
    "infra/prod": (
        ".terraform.lock.hcl amplify-custom-headers.json main.tf outputs.tf prod.tfvars.example "
        "variables.tf versions.tf"
    ),
    # npm scripts and GitHub Actions invoke the CLI files by these exact paths.
    "scripts": (
        "compile-api-requirements.sh quality-gate.sh run-db-tests.sh run-e2e.sh setup-api.sh"
    ),
    "scripts/ci": (
        "audit-test-surface.py check_bundle_size.py check_npm_audit.py check_npm_licenses.py "
        "last-successful-release.sh plan_django_tests.py plan_e2e_tests.py "
        "retry_transient_failures.py summarize_workflow_jobs.py terraform-check.sh validate_amplify_static_export.py "
        "validate_dependabot_labels.py validate_deployment_contract.py validate_tool_versions.py"
    ),
    "src/api": (
        ".dockerignore .env.example Dockerfile docker-entrypoint.sh manage.py package.json "
        "pyproject.toml"
    ),
    "src/api/config": "__init__.py asgi.py test_runner.py urls.py wsgi.py",
    # Django loads these packages, model names, routes and base templates by convention.
    "src/api/apps": "__init__.py",
    "src/api/apps/authn": "__init__.py apps.py authentication.py constants.py urls.py views.py",
    "src/api/apps/authn/models": "__init__.py",
    "src/api/apps/core": "__init__.py apps.py urls.py",
    "src/api/apps/core/templates": "403.html 404.html index.html",
    "src/api/apps/mail": "__init__.py apps.py",
    "src/api/apps/scheduling": "__init__.py apps.py permissions.py urls.py validators.py views.py",
    # unittest on Python 3.12 needs a regular package to descend into test suites.
    **{
        f"src/api/apps/{app}/tests": "__init__.py"
        for app in ("authn", "core", "mail", "scheduling")
    },
    "src/e2e": "playwright.config.js",
    "src/web": (
        ".dockerignore .prettierignore Dockerfile amplify-routes.json eslint.config.mjs "
        "jest.config.js jsconfig.json next.config.js package-lock.docker.json package.json"
    ),
    # Next.js resolves metadata and public URLs from the filesystem. Jest has a
    # separate coverage gate for the meeting calendar entry point.
    "src/web/app": (
        "apple-icon.png icon.png layout.js not-found.js opengraph-image.alt.txt "
        "opengraph-image.png twitter-image.alt.txt twitter-image.png"
    ),
    "src/web/lib": "meetingWindows.js",
    "src/web/public": "favicon.ico homepage.png logo192.png logo512.png manifest.json robots.txt",
}


def is_migration(path):
    return path.match("src/api/apps/*/migrations/[0-9][0-9][0-9][0-9]_*.py")


class RepositoryLayoutTests(TestCase):
    @classmethod
    def setUpClass(cls):
        audit = load_audit()
        cls.root = audit.ROOT
        cls.files = defaultdict(set)
        cls.branches = set()
        for name in audit.tracked_files():
            path = Path(name)
            cls.files[path.parent].add(path.name)
            cls.branches.update(path.parent.parents)

    def test_only_known_entry_points_share_a_directory_with_subdirectories(self):
        errors = []
        for folder in sorted(self.files.keys() & self.branches):
            permitted = MIXED_ROOTS.get(folder.as_posix(), "").split()
            errors.extend(
                str(folder / name) for name in sorted(self.files[folder].difference(permitted))
            )
        self.assertEqual(errors, [], "Move these files to leaf directories")

    def test_at_most_eight_files_per_directory(self):
        errors = {}
        for folder, files in self.files.items():
            if len(files) <= 8:
                continue
            # The workflows and workspace use more than eight fixed entry points.
            if folder.as_posix() in {"scripts/ci", "src/web"} and files.issubset(
                MIXED_ROOTS[folder.as_posix()].split()
            ):
                continue
            # Django requires each app's numbered migrations to remain together.
            if all(is_migration(folder / name) for name in files - {"__init__.py"}):
                continue
            errors[str(folder)] = len(files)
        self.assertEqual(errors, {})

    def test_at_most_two_hundred_lines_including_blanks(self):
        errors = {}
        for folder, files in self.files.items():
            for name in files:
                path = folder / name
                if path.as_posix() in LONG_FILES or is_migration(path):
                    continue
                if path.suffix.lower() in {".png", ".ico"}:
                    continue
                count = len((self.root / path).read_bytes().splitlines())
                if count > 200:
                    errors[str(path)] = count
        self.assertEqual(errors, {})
