"""Load a fresh copy of the audit script for each test of the repository."""

import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "audit-test-surface.py"


def load_audit():
    spec = importlib.util.spec_from_file_location("resource_audit", SCRIPT)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {SCRIPT}")
    audit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(audit)
    return audit
